import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { publicRegistrationRoles } from '@roommate-contracts/accounts';
import { internalUrl } from '@roommate/service-runtime/node';
import * as oidc from 'openid-client';

export const googleSignupPath = '/api/registration/oauth/google';
const googleCallback = `${googleSignupPath}/callback`;
export const googleCookie = 'roommate_google_signup';
export const googleFlowTtl = 10 * 60 * 1000;

interface Flow {
  origin: string;
  verifier: string;
  nonce: string;
  roles: string[];
  expiresAt: number;
}

function selectedRoles(body: unknown): string[] {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Invalid Google signup details.');
  }
  const { roles = [] } = body as { roles?: unknown };
  const allowed = new Set<string>(publicRegistrationRoles);
  if (!Array.isArray(roles) || roles.length > allowed.size || roles.some((role) => !allowed.has(role))) {
    throw new BadRequestException('Select supported registration roles.');
  }
  return [...new Set<string>(roles)];
}

@Injectable()
export class GoogleSignup {
  private config?: Promise<oidc.Configuration>;
  private readonly flows = new Map<string, Flow>();

  get enabled(): boolean {
    return process.env.GOOGLE_SIGNUP_ENABLED === 'true' &&
      Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.REGISTRATION_PUBLIC_ORIGIN);
  }

  private assertEnabled(): void {
    if (!this.enabled) throw new ServiceUnavailableException('Google sign-up is unavailable.');
  }

  async begin(body: unknown) {
    this.assertEnabled();
    const roles = selectedRoles(body);
    const config = await this.configuration();
    const origin = internalUrl(process.env.REGISTRATION_PUBLIC_ORIGIN, 'REGISTRATION_PUBLIC_ORIGIN');
    const now = Date.now();
    for (const [state, flow] of this.flows) if (flow.expiresAt <= now) this.flows.delete(state);
    if (this.flows.size >= 200) throw new ServiceUnavailableException('Google sign-up is busy. Try again later.');

    const state = oidc.randomState();
    const verifier = oidc.randomPKCECodeVerifier();
    const nonce = oidc.randomNonce();
    const authorization = oidc.buildAuthorizationUrl(config, {
      redirect_uri: new URL(googleCallback, origin).href,
      scope: 'openid email profile',
      state, nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
    });
    this.flows.set(state, { origin, nonce, verifier, roles, expiresAt: now + googleFlowTtl });
    return { url: authorization.href, state, secure: origin.startsWith('https:') };
  }

  async complete(params: URLSearchParams, cookie: string | undefined) {
    this.assertEnabled();
    const state = params.get('state');
    if (!state || state !== cookie) throw new BadRequestException('Google sign-up session does not match.');
    const flow = this.flows.get(state);
    this.flows.delete(state);
    if (!flow || flow.expiresAt <= Date.now()) throw new BadRequestException('Google sign-up session expired.');

    const callback = new URL(googleCallback, flow.origin);
    callback.search = params.toString();
    const tokens = await oidc.authorizationCodeGrant(await this.configuration(), callback, {
      expectedState: state,
      expectedNonce: flow.nonce,
      pkceCodeVerifier: flow.verifier,
    });
    const claims = tokens.claims();
    if (!claims || claims.email_verified !== true || typeof claims.email !== 'string' ||
        typeof claims.name !== 'string' || !claims.name.trim() || !claims.sub) {
      throw new BadRequestException('Google must provide a name and verified email address.');
    }
    return { provider: 'google', subject: claims.sub, email: claims.email, fullName: claims.name, roles: flow.roles };
  }

  private async configuration() {
    this.config ??= oidc.discovery(new URL('https://accounts.google.com'), process.env.GOOGLE_CLIENT_ID!,
      process.env.GOOGLE_CLIENT_SECRET!, undefined, { timeout: 8, execute: [oidc.enableNonRepudiationChecks] })
      .catch(() => {
        this.config = undefined;
        throw new ServiceUnavailableException('Google sign-up is temporarily unavailable.');
      });
    return this.config;
  }
}
