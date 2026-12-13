import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Code, ConnectError } from '@connectrpc/connect';
import { validRegistrationPassword } from '@roommate-contracts/accounts';
import { parseUuid } from '@roommate/service-runtime/node';
import { randomUUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { PasswordHasher } from './password-hasher.js';

@Injectable()
export class PasswordRecovery {
  constructor(@InjectDataSource('authentication') private readonly source: DataSource, private readonly passwords: PasswordHasher) {}

  private async withPrincipal<T>(account: string, digest: string, operation: (db: EntityManager, id?: number) => Promise<T>) {
    if (!/^[a-f0-9]{64}$/.test(digest)) throw new ConnectError('Invalid reset request.', Code.InvalidArgument);
    const uuid = parseUuid(account);
    try {
      return await this.source.transaction(async db => {
        // Password sign-in and reset both serialize credential changes on the principal.
        const [principal] = await db.query(`SELECT p.id FROM auth.auth_principal p
          JOIN auth.password_credential c ON c.principal_id=p.id
          WHERE p.account_uuid=$1 AND p.provisioning_status IN ('pending','ready') FOR UPDATE OF p`, [uuid]);
        return operation(db, principal?.id);
      });
    } catch (error) {
      if (error instanceof ConnectError) throw error;
      throw new ConnectError('Password recovery is temporarily unavailable.', Code.Unavailable);
    }
  }

  issue(account: string, digest: string) {
    return this.withPrincipal(account, digest, async (db, id) => {
      if (!id) return false;
      const recent = await db.query(`SELECT 1 FROM auth.recovery_request WHERE principal_id=$1
        AND created_at > now() - interval '1 minute' LIMIT 1`, [id]);
      if (recent.length) return false;
      await db.query(`INSERT INTO auth.recovery_request
        (uuid, principal_id, token_hash, status, failed_attempt_count, created_at, expires_at)
        VALUES ($1,$2,$3,'pending',0,now(),now() + interval '30 minutes')`, [randomUUID(), id, digest]);
      return true;
    });
  }

  reset(account: string, digest: string, password: string, signal: AbortSignal) {
    if (!validRegistrationPassword(password)) throw new ConnectError('Invalid new password.', Code.InvalidArgument);
    return this.withPrincipal(account, digest, async (db, id) => {
      const [request] = await db.query(`SELECT id FROM auth.recovery_request WHERE principal_id=$1 AND token_hash=$2
        AND status='pending' AND expires_at>clock_timestamp()`, [id ?? null, digest]);
      if (!request) throw new ConnectError('Invalid or expired reset link.', Code.FailedPrecondition);
      const hash = await this.passwords.hash(password);
      if (signal.aborted) throw new ConnectError('Request cancelled.', Code.Canceled);
      await db.query(`UPDATE auth.password_credential SET password_hash=$2, changed_at=now(),
        credential_version=credential_version+1 WHERE principal_id=$1`, [id, hash]);
      await db.query('UPDATE auth.auth_principal SET failed_login_count=0,locked_until=NULL WHERE id=$1', [id]);
      await db.query("UPDATE auth.recovery_request SET status='consumed',consumed_at=now() WHERE id=$1", [request.id]);
      await db.query("UPDATE auth.recovery_request SET status='superseded' WHERE principal_id=$1 AND status='pending'", [id]);
    });
  }
}
