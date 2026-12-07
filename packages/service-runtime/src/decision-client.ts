import { ServiceUnavailableException } from '@nestjs/common';
import { internalUrl } from './node.js';
import { createContextSigner, createContextVerifier, type VerifiedContext } from './request-context.js';
import type { CheckAccessRequest, CheckAccessResponse } from '@roommate-contracts/authorization';

type Scalar = string | number | boolean | null;

type Decision = (resource: string, action: string, target?: Readonly<Record<string, Scalar>>) => Promise<boolean>;
const decisions = new WeakMap<VerifiedContext, Decision>();

export function createAuthorizedContextVerifier(service: string, env: NodeJS.ProcessEnv = process.env) {
  const verify = createContextVerifier(service, env);
  const signer = createContextSigner(service, env);
  const endpoint = internalUrl(env.AUTHORIZATION_URL, 'AUTHORIZATION_URL') + '/internal/authorization/decisions';
  return async (header: string | undefined | null) => {
    const identity = await verify(header);
    decisions.set(identity, async (resource, action, target = {}) => {
      try {
        const token = await signer.delegate('authorization', identity);
        const response = await fetch(endpoint, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3000),
          headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
          body: JSON.stringify({ resource, action, target } satisfies Pick<CheckAccessRequest, 'resource' | 'action' | 'target'>),
        });
        if (!response.ok) throw new Error('Decision request failed.');
        const result: Partial<CheckAccessResponse> | null = await response.json();
        if (typeof result?.allowed !== 'boolean') throw new Error('Invalid decision.');
        return result.allowed;
      } catch {
        throw new ServiceUnavailableException('Authorization service unavailable.');
      }
    });
    return identity;
  };
}

export function requestDecision(identity: VerifiedContext, ...args: Parameters<Decision>): Promise<boolean> {
  const decide = decisions.get(identity);
  return decide ? decide(...args) : Promise.resolve(false);
}
