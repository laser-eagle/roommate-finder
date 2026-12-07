import { authorizationFixture } from '../../../authorization/test/fixture.mjs';
import { createAuthorizedContextVerifier } from '@roommate/service-runtime/decision-client';
import { ForbiddenException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, afterEach, expect, it, vi } from 'vitest';
import type { ActivationMailer } from '../email/activation-mailer.js';
import { accountPolicy } from './account-policy.js';
import { AccountSettings } from './account-settings.js';

let pdp: Awaited<ReturnType<typeof authorizationFixture>>;
beforeAll(async () => { pdp = await authorizationFixture(['gateway', 'accounts']); });
afterAll(async () => { await pdp.close(); });
async function identity(actor: ReturnType<typeof randomUUID>) {
  return createAuthorizedContextVerifier('accounts', pdp.env('accounts'))(
    'Bearer ' + await pdp.signer('gateway').actor('accounts', actor));
}

function fixture() {
  const query = vi.fn();
  const transaction = vi.fn(async (run: (manager: { query: typeof query }) => Promise<void>) => run({ query }));
  const send = vi.fn();
  const settings = new AccountSettings({ transaction } as unknown as DataSource,
    { send } as unknown as ActivationMailer);
  return { settings, query, transaction, send };
}

afterEach(() => vi.unstubAllEnvs());

it('denies a different actor on every protected entry point before accessing account data', async () => {
  const { settings, transaction, send } = fixture();
  const context = { actor: await identity(randomUUID()), target: randomUUID() };
  expect(await accountPolicy.grants(context)).toEqual([]);
  await expect(settings.list(context)).rejects.toThrow(ForbiddenException);
  await expect(settings.addEmail(context, 'example@example.test')).rejects.toThrow(ForbiddenException);
  await expect(settings.makePrimary(context, randomUUID())).rejects.toThrow(ForbiddenException);
  expect(transaction).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it('grants the owner the declared operations and dispatches the add to that account', async () => {
  vi.stubEnv('ACCOUNT_EMAIL_PROOF_SECRET', 'test-only-credential-for-account-policy');
  const { settings, query, send } = fixture();
  const target = randomUUID();
  const context = { actor: await identity(target), target };
  expect((await accountPolicy.grants(context)).sort()).toEqual(['emails.add', 'emails.makePrimary', 'emails.read']);
  query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 9, primary_email_id: 10 }])
    .mockResolvedValueOnce([]).mockResolvedValueOnce([{ uuid: randomUUID(), added_at: new Date() }]);
  await settings.addEmail(context, ' New@example.test ');
  expect(query.mock.calls[1][1]).toEqual([target]);
  expect(query.mock.calls[3][1]).toEqual([9, 'new@example.test']);
  expect(send).toHaveBeenCalledOnce();
});
