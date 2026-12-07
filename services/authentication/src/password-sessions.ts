import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Code, ConnectError } from '@connectrpc/connect';
import { createHash, randomBytes, type UUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { parseUuid } from '@roommate/service-runtime/node';
import Principal from './persistence/postgresql/entities/auth_principal.entity.js';
import Credential from './persistence/postgresql/entities/password_credential.entity.js';
import Session from './persistence/postgresql/entities/account_session.entity.js';
import { PasswordHasher } from './password-hasher.js';

const lifetimeSeconds = 30 * 24 * 60 * 60;
const lockMillis = 15 * 60 * 1000;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const dummyHash = `$scrypt$131072$8$1$${'0'.repeat(32)}$${'0'.repeat(128)}`;

const activeSessionQuery = `SELECT p.id AS principal_id, p.account_uuid FROM auth.account_session s
  JOIN auth.auth_principal p ON p.id=s.principal_id AND p.provisioning_status IN ('pending','ready')
  JOIN auth.password_credential c ON c.principal_id=p.id AND c.credential_version=s.credential_version
  WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()`;

function tokenDigest(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function rejected(): ConnectError {
  return new ConnectError('Sign-in credentials or session are invalid.', Code.Unauthenticated);
}

@Injectable()
export class PasswordSessions {
  constructor(@InjectDataSource('authentication') private readonly source: DataSource, private readonly passwords: PasswordHasher) {}

  async create(account: string, password: string, previousToken?: string, signal?: AbortSignal) {
    if (!password || [...password].length > 128) throw rejected();
    let accountUuid: UUID | undefined;
    try { accountUuid = parseUuid(account); } catch { /* Unknown addresses take the same password check. */ }

    try {
      if (!accountUuid) {
        await this.passwords.matches(password, dummyHash);
        throw rejected();
      }
      const token = await this.source.transaction(async (manager) => {
        const principals = manager.getRepository(Principal);
        const principal = await principals.findOne({ where: { account_uuid: accountUuid }, lock: { mode: 'pessimistic_write' } });
        const now = new Date();
        const locked = Boolean(principal?.locked_until && principal.locked_until > now);
        const credential = principal && ['pending', 'ready'].includes(principal.provisioning_status) && !locked
          ? await manager.getRepository(Credential).findOneBy({ principal_id: principal.id }) : null;
        const matched = await this.passwords.matches(password, credential?.password_hash ?? dummyHash);
        if (signal?.aborted) throw new ConnectError('Request cancelled.', Code.Canceled);
        if (!principal || !credential) return null;

        if (!matched) {
          const count = principal.locked_until ? 1 : principal.failed_login_count + 1;
          await principals.update(principal.id, {
            failed_login_count: count,
            locked_until: count >= 5 ? new Date(now.getTime() + lockMillis) : null,
          });
          return null;
        }

        const fresh = randomBytes(32).toString('base64url');
        const sessions = manager.getRepository(Session);
        await principals.update(principal.id, { failed_login_count: 0, locked_until: null });
        await sessions.insert({
          principal_id: principal.id, token_hash: tokenDigest(fresh), credential_version: credential.credential_version,
          created_at: now, last_seen_at: now, expires_at: new Date(now.getTime() + lifetimeSeconds * 1000),
        });
        if (previousToken && tokenPattern.test(previousToken)) {
          await manager.query('UPDATE auth.account_session SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL', [tokenDigest(previousToken)]);
        }
        return fresh;
      });
      if (!token) throw rejected();
      return { token, lifetimeSeconds };
    } catch (error) {
      if (error instanceof ConnectError) throw error;
      throw new ConnectError('Sign-in is temporarily unavailable.', Code.Unavailable);
    }
  }

  async get(token: string) {
    if (!tokenPattern.test(token)) throw rejected();
    try {
      const [session] = await this.source.query(activeSessionQuery, [tokenDigest(token)]);
      if (!session) throw rejected();
      return { accountUuid: session.account_uuid as UUID };
    } catch (error) {
      if (error instanceof ConnectError) throw error;
      throw new ConnectError('Session lookup is temporarily unavailable.', Code.Unavailable);
    }
  }

  async revoke(token: string) {
    if (!tokenPattern.test(token)) return;
    try {
      await this.source.query('UPDATE auth.account_session SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL', [tokenDigest(token)]);
    } catch {
      throw new ConnectError('Sign-out is temporarily unavailable.', Code.Unavailable);
    }
  }

  async revokeAll(token: string) {
    if (!tokenPattern.test(token)) throw rejected();
    const digest = tokenDigest(token);
    try {
      await this.source.transaction(async manager => {
        // Serialize with sign-in and password reset, then validate the calling session under the lock.
        await manager.query(`SELECT id FROM auth.auth_principal WHERE id=(
          SELECT principal_id FROM auth.account_session WHERE token_hash=$1
        ) FOR UPDATE`, [digest]);
        const [session] = await manager.query(activeSessionQuery, [digest]);
        if (!session) throw rejected();
        await manager.query('UPDATE auth.account_session SET revoked_at=now() WHERE principal_id=$1 AND revoked_at IS NULL', [session.principal_id]);
      });
    } catch (error) {
      if (error instanceof ConnectError) throw error;
      throw new ConnectError('Sign-out is temporarily unavailable.', Code.Unavailable);
    }
  }
}
