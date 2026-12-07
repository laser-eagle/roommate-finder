import { createHash, createPrivateKey, createPublicKey, type KeyObject, type UUID } from 'node:crypto';
import { decodeProtectedHeader, jwtVerify, SignJWT } from 'jose';
import { parseUuid } from './node.js';
import { currentTraceId, logTrace } from './request-trace.js';

const type = 'roommate-context+jwt';
const algorithm = 'ES256';
const lifetime = 60;
const maxHops = 4;
const maxTokenLength = 12_000;

export type ServiceAudience = `roommate:${string}`;

export interface VerifiedContext {
  /** Service that signed this hop, verified against that service's configured public key. */
  readonly caller: string;
  /** User authenticated by Gateway, or null for a request without a user. */
  readonly actor: UUID | null;
  /** First service in the verified chain. */
  readonly origin: string;
  readonly audience: string;
}

interface Proof {
  readonly traceId: string;
  readonly token: string;
  readonly expiry: number;
  readonly hops: number;
  readonly parent?: VerifiedContext;
}

// Keep the bearer credential out of request logs and JSON representations.
const proofs = new WeakMap<object, Proof>();

/** The original request as independently verified by the decision service. */
export function authorizationSubject(context: VerifiedContext): VerifiedContext {
  const parent = proofs.get(context)?.parent;
  if (context.audience !== 'authorization' || !parent || parent.audience !== context.caller) {
    throw new Error('A delegated authorization request is required.');
  }
  return parent;
}

export function verifiedTraceId(identity: object): string | undefined {
  return proofs.get(identity)?.traceId;
}

function serviceName(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(value)) throw new Error('Invalid service identity.');
  return value;
}

function checkKey(key: KeyObject) {
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
    throw new Error('Request context keys must use P-256.');
  }
  return key;
}

function publicKeys(env: NodeJS.ProcessEnv): Map<string, KeyObject> {
  if (!env.SERVICE_CONTEXT_PUBLIC_KEYS) throw new Error('SERVICE_CONTEXT_PUBLIC_KEYS is required.');
  const configured: unknown = JSON.parse(env.SERVICE_CONTEXT_PUBLIC_KEYS);
  if (!configured || typeof configured !== 'object' || Array.isArray(configured)) throw new Error('Invalid public key registry.');
  const keys = new Map<string, KeyObject>();
  const known = new Set<string>();
  for (const [name, pem] of Object.entries(configured)) {
    if (typeof pem !== 'string' || !pem.startsWith('-----BEGIN PUBLIC KEY-----')) {
      throw new Error('Expected a public PEM key for ' + name);
    }
    const key = checkKey(createPublicKey(pem));
    const fingerprint = key.export({ format: 'der', type: 'spki' }).toString('base64');
    if (known.has(fingerprint)) throw new Error('Each service must have a distinct context key.');
    known.add(fingerprint);
    keys.set(serviceName(name), key);
  }
  if (!keys.size) throw new Error('The context key registry is empty.');
  return keys;
}

export function createContextSigner(service: string, env: NodeJS.ProcessEnv = process.env) {
  serviceName(service);
  if (!env.SERVICE_CONTEXT_PRIVATE_KEY) throw new Error('SERVICE_CONTEXT_PRIVATE_KEY is required.');
  const key = checkKey(createPrivateKey(env.SERVICE_CONTEXT_PRIVATE_KEY));

  async function sign(audience: string, subject?: UUID, parent?: Proof) {
    const now = Math.floor(Date.now() / 1000);
    const expiry = Math.min(now + lifetime, parent?.expiry ?? Infinity);
    if (expiry <= now || (parent?.hops ?? 0) >= maxHops + Number(audience === 'authorization')) throw new Error('Context delegation limit reached.');
    const traceId = parent?.traceId ?? currentTraceId();
    const jwt = new SignJWT(parent ? { parent: parent.token } : { trace_id: traceId })
      .setProtectedHeader({ alg: algorithm, typ: type, kid: service })
      .setIssuer(service).setAudience(serviceName(audience)).setIssuedAt(now).setExpirationTime(expiry);
    if (subject) jwt.setSubject(subject);
    const token = await jwt.sign(key);
    logTrace(traceId, service, 'service.call.signed', { audience });
    return token;
  }

  return {
    service: (audience: string) => sign(audience),
    actor(audience: string, uuid: string) {
      if (service !== 'gateway') throw new Error('Only Gateway can attest a user identity.');
      return sign(audience, parseUuid(uuid));
    },
    delegate(audience: string, context: VerifiedContext) {
      const proof = proofs.get(context);
      if (!proof || context.audience !== service) throw new Error('Delegation requires a context verified for this service.');
      return sign(audience, undefined, proof);
    },
  };
}

export function createContextVerifier(service: string, env: NodeJS.ProcessEnv = process.env) {
  serviceName(service);
  const keys = publicKeys(env);

  async function verify(token: string, audience: string, depth: number): Promise<VerifiedContext> {
    if (depth >= maxHops + Number(service === 'authorization') || token.length > maxTokenLength) throw new Error('Invalid request context.');
    const issuer = serviceName(decodeProtectedHeader(token).kid);
    const key = keys.get(issuer);
    if (!key) throw new Error('Untrusted context issuer.');
    const { payload } = await jwtVerify(token, key, {
      algorithms: [algorithm], typ: type, issuer, audience, maxTokenAge: lifetime, requiredClaims: ['iat', 'exp'],
    });
    const { iat, exp } = payload;
    if (payload.aud !== audience || typeof iat !== 'number' || typeof exp !== 'number' ||
        !Number.isSafeInteger(iat) || !Number.isSafeInteger(exp) || exp <= iat || exp - iat > lifetime) {
      throw new Error('Invalid context claims.');
    }
    let parent: VerifiedContext | undefined;
    let actor: UUID | null = null;
    let origin = issuer;
    let hops = 1;
    let traceId: string;
    if (payload.parent !== undefined) {
      if (typeof payload.parent !== 'string' || payload.sub !== undefined || payload.trace_id !== undefined) throw new Error('Invalid delegated context.');
      // The previous recipient must be the signer of this hop. Every signature is checked.
      parent = await verify(payload.parent, issuer, depth + 1);
      const proof = proofs.get(parent)!;
      if (exp > proof.expiry) throw new Error('Delegation cannot extend the original credential.');
      actor = parent.actor;
      origin = parent.origin;
      hops += proof.hops;
      traceId = proof.traceId;
    } else {
      if (payload.sub !== undefined) {
        if (issuer !== 'gateway' || typeof payload.sub !== 'string') throw new Error('Invalid user identity assertion.');
        actor = parseUuid(payload.sub);
      }
      // A still-valid root proof issued before tracing must correlate across delegated calls.
      const id = payload.trace_id ?? createHash('sha256').update(token).digest('hex').slice(0, 32);
      if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) throw new Error('Invalid trace ID.');
      traceId = id;
    }
    const context = Object.freeze({ caller: issuer, audience, actor, origin });
    proofs.set(context, { token, expiry: exp, hops, traceId, parent });
    if (depth === 0) logTrace(traceId, service, 'service.call.verified', { caller: issuer, origin });
    return context;
  }

  return async (authorization: string | null | undefined): Promise<VerifiedContext> => {
    if (typeof authorization !== 'string' || authorization.length > maxTokenLength + 7) throw new Error('Bearer context required.');
    const match = /^Bearer ([^\s,]+)$/i.exec(authorization);
    if (!match) throw new Error('Bearer context required.');
    return verify(match[1], service, 0);
  };
}
