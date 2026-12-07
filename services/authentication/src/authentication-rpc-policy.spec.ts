import { authorizationFixture } from '../../authorization/test/fixture.mjs';
import { randomUUID } from 'node:crypto';
import { Code } from '@connectrpc/connect';
import { AuthenticationService } from '@roommate-contracts/authentication';
import { createContextVerifier } from '@roommate/service-runtime/request-context';
import { onTestFinished, expect, it, vi } from 'vitest';
import { authenticationRpcAccess } from './authentication-rpc-policy.js';

it('authorizes the receiving operation using the verified caller, origin and actor', async () => {
  const pdp = await authorizationFixture(['gateway', 'accounts', 'jobs', 'authentication']);
  onTestFinished(() => pdp.close());
  const env = pdp.env('authentication');
  const gateway = pdp.signer('gateway');
  const accounts = pdp.signer('accounts');
  const jobs = pdp.signer('jobs');
  const verifyForAccounts = createContextVerifier('accounts', env);
  const incoming = await verifyForAccounts('Bearer ' + await gateway.service('accounts'));
  const delegated = 'Bearer ' + await accounts.delegate('authentication', incoming);
  const direct = 'Bearer ' + await gateway.service('authentication');
  const serviceJob = 'Bearer ' + await accounts.service('authentication');
  const next = vi.fn();
  const dispatch = authenticationRpcAccess(env)(next);
  const call = (method: keyof typeof AuthenticationService.method, authorization: string) =>
    dispatch({ service: AuthenticationService, method: AuthenticationService.method[method], header: new Headers({ authorization }) } as Parameters<typeof dispatch>[0]);

  await expect(call('ensurePasswordCredential', direct)).rejects.toMatchObject({ code: Code.PermissionDenied });
  await expect(call('createPasswordSession', delegated)).rejects.toMatchObject({ code: Code.PermissionDenied });
  await expect(call('ensurePasswordCredential', '')).rejects.toMatchObject({ code: Code.Unauthenticated });
  for (const parent of [await jobs.service('accounts'), await gateway.actor('accounts', randomUUID())]) {
    const hop = await accounts.delegate('authentication', await verifyForAccounts('Bearer ' + parent));
    await expect(call('ensurePasswordCredential', 'Bearer ' + hop)).rejects.toMatchObject({ code: Code.PermissionDenied });
  }
  expect(next).not.toHaveBeenCalled();
  await call('ensurePasswordCredential', delegated);
  await call('createPasswordSession', direct);
  await call('ensurePasswordCredential', serviceJob);
  expect(next).toHaveBeenCalledTimes(3);
});
