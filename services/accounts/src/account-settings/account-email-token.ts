import { createHmac, timingSafeEqual, type UUID } from 'node:crypto';
import { GoneException } from '@nestjs/common';
import { parseUuid } from '@roommate/service-runtime/node';

const lifetimeSeconds = 24 * 60 * 60;

export function emailLinkExpires(addedAt: Date): number {
  return Math.floor(addedAt.getTime() / 1000) + lifetimeSeconds;
}

export function accountEmailProofKey(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.ACCOUNT_EMAIL_PROOF_SECRET;
  if (!secret || secret.length < 32) throw new Error('ACCOUNT_EMAIL_PROOF_SECRET requires at least 32 characters.');
  return secret;
}

function sign(payload: string): string {
  return createHmac('sha256', accountEmailProofKey()).update(`account-email-verification:v1:${payload}`).digest('base64url');
}

export function createEmailToken(emailUuid: UUID, addedAt: Date): string {
  const payload = `${emailUuid}.${emailLinkExpires(addedAt)}`;
  return `${payload}.${sign(payload)}`;
}

export function readEmailToken(token: unknown): UUID {
  const match = typeof token === 'string' && /^([0-9a-f-]{36})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (match) {
    const [, uuid, expiry, signature] = match;
    const expected = sign(`${uuid}.${expiry}`);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(signature)) && Number(expiry) > Date.now() / 1000) {
      try { return parseUuid(uuid); } catch { /* Treat a malformed identifier as an invalid link. */ }
    }
  }
  throw new GoneException('This verification link is invalid or expired.');
}
