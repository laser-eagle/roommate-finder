import type { VerifiedContext } from '@roommate/service-runtime/request-context';
import { BadRequestException, GoneException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomBytes, type UUID } from 'node:crypto';
import type { DataSource, QueryRunner } from 'typeorm';
import { ActivationMailer } from '../email/activation-mailer.js';
import { AuthenticationClient } from './authentication-client.js';
import type { RegistrationRequest } from '../persistence/postgresql/models/registration_request.js';

function digest(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

interface ActivationRow {
  challenge_id: number;
  consumed_at: Date | null;
  expired: boolean;
  registration_id: number;
  registration_uuid: UUID;
  registration_status: string;
  account_id: number;
  account_uuid: UUID;
  account_status: string;
  email_id: number;
}

@Injectable()
export class EmailActivation {
  constructor(
    @InjectDataSource('accounts') private readonly source: DataSource,
    private readonly mailer: ActivationMailer,
    private readonly authentication: AuthenticationClient,
  ) {}

  async sendOnce(runner: QueryRunner, registration: RegistrationRequest): Promise<void> {
    const sent = await runner.query(
      `SELECT 1 FROM accounts.activation_challenge WHERE registration_id=$1 AND method='email' AND sent_at IS NOT NULL`,
      [registration.id],
    );
    if (sent.length) return;

    const token = randomBytes(32).toString('base64url');
    const [challenge] = await runner.query(
      `INSERT INTO accounts.activation_challenge (registration_id,method,token_hash,failed_attempt_count,created_at,expires_at)
       VALUES ($1,'email',$2,0,now(),$3) RETURNING id`, [registration.id, digest(token), registration.expires_at],
    );
    await this.mailer.send(registration.normalized_email, token);
    await runner.query('UPDATE accounts.activation_challenge SET sent_at=now() WHERE id=$1', [challenge.id]);
  }

  async verify(body: unknown, context: VerifiedContext): Promise<{ status: 'active' }> {
    const token = (body as { token?: unknown } | null)?.token;
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      throw new BadRequestException('Invalid verification link.');
    }

    const activation = await this.source.transaction(async (manager) => {
      const [row] = await manager.query(`SELECT c.id challenge_id,c.consumed_at,c.expires_at<=now() expired,
          r.id registration_id,r.uuid registration_uuid,r.status registration_status,
          a.id account_id,a.uuid account_uuid,a.status account_status,e.id email_id
        FROM accounts.activation_challenge c
        JOIN accounts.registration_request r ON r.id=c.registration_id
        JOIN accounts.account a ON a.uuid=r.account_uuid
        JOIN accounts.account_email e ON e.uuid=r.email_uuid
          AND e.account_id=a.id AND e.deleted_at IS NULL
        WHERE c.token_hash=$1 AND c.method='email'
          AND EXISTS (SELECT 1 FROM accounts.provisioning_step p WHERE p.registration_id=r.id
            AND p.account_id=a.id AND p.status='completed' AND p.step_name IN ('password_credential','oauth_identity'))
        FOR UPDATE OF c,r,a`, [digest(token)]) as ActivationRow[];

      if (!row || !['provisioning', 'completed'].includes(row.registration_status) ||
          !['pending', 'active'].includes(row.account_status)) {
        throw new GoneException('Verification link is invalid or expired.');
      }
      const resumable = row.consumed_at && row.account_status === 'active' && row.registration_status === 'provisioning';
      if (row.expired && !resumable) throw new GoneException('Verification link is invalid or expired.');
      if (resumable || (row.account_status === 'active' && row.registration_status === 'completed')) return row;
      if (row.consumed_at || row.account_status !== 'pending') throw new GoneException('Verification link is invalid.');

      await manager.query('UPDATE accounts.account_email SET verified_at=COALESCE(verified_at,now()) WHERE id=$1', [row.email_id]);
      await manager.query("UPDATE accounts.account SET status='active',updated_at=now(),version=version+1 WHERE id=$1", [row.account_id]);
      await manager.query(
        "UPDATE accounts.account_role SET status='active' WHERE account_id=$1 AND status='pending' AND role_code IN ('renter','roommate_seeker')",
        [row.account_id],
      );
      await manager.query('UPDATE accounts.activation_challenge SET consumed_at=now() WHERE id=$1', [row.challenge_id]);
      return row;
    });

    // Accounts commits first. Retrying the same link can finish bringing Authentication online after a failure.
    try {
      await this.authentication.activateRegistration(activation.account_uuid, activation.registration_uuid, context);
      await this.source.query(`UPDATE accounts.registration_request SET status='completed',completed_at=now()
        WHERE id=$1 AND status='provisioning'`, [activation.registration_id]);
    } catch {
      throw new ServiceUnavailableException('Activation is temporarily unavailable. Try the same link again.');
    }
    return { status: 'active' };
  }
}
