import {
  BadRequestException, ConflictException, GoneException, Injectable, NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { UUID } from 'node:crypto';
import type { DataSource, EntityManager } from 'typeorm';
import { createEmailToken, emailLinkExpires, readEmailToken } from './account-email-token.js';
import { ActivationMailer } from '../email/activation-mailer.js';
import { normalizeEmail } from '../email/email-address.js';
import { accountPolicy } from './account-policy.js';

interface AccountRow { id: number; primary_email_id: number }
interface EmailRow {
  id: number;
  uuid: UUID;
  normalized_email: string;
  added_at: Date;
  verified_at: Date | null;
  primary: boolean;
  signup: boolean;
}

const maxEmailAddresses = 10;

@Injectable()
export class AccountSettings {
  readonly list = accountPolicy.bind('loadEmails', (target) => this.#list(target));
  readonly addEmail = accountPolicy.bind('addEmail', (target, email: unknown) => this.#addEmail(target, email));
  readonly makePrimary = accountPolicy.bind('makePrimaryEmail', (target, emailUuid: UUID) => this.#makePrimary(target, emailUuid));

  constructor(
    @InjectDataSource('accounts') private readonly source: DataSource,
    private readonly mailer: ActivationMailer,
  ) {}

  private async owner(manager: EntityManager, uuid: UUID, lock = false): Promise<AccountRow> {
    const [account] = await manager.query(
      `SELECT id,primary_email_id FROM accounts.account WHERE uuid=$1 AND status IN ('pending','active')${lock ? ' FOR UPDATE' : ''}`,
      [uuid],
    ) as AccountRow[];
    if (!account) throw new UnauthorizedException('Sign in to continue.');
    return account;
  }

  private async currentEmails(manager: EntityManager, account: AccountRow): Promise<EmailRow[]> {
    return manager.query(
      `SELECT e.id,e.uuid,e.normalized_email,e.added_at,e.verified_at,(e.id=$2) AS "primary",
        EXISTS (SELECT 1 FROM accounts.registration_request r WHERE r.email_uuid=e.uuid) AS signup
       FROM accounts.account_email e WHERE e.account_id=$1 AND e.deleted_at IS NULL
       ORDER BY (e.id=$2) DESC,e.added_at,e.id`, [account.id, account.primary_email_id],
    );
  }

  async #list(uuid: UUID) {
    return this.source.transaction('REPEATABLE READ', async (manager) => {
      const account = await this.owner(manager, uuid);
      const emails = await this.currentEmails(manager, account);
      return { emails: emails.map((email) => ({
        uuid: email.uuid, email: email.normalized_email, verified: email.verified_at !== null, primary: email.primary,
        canResend: !email.signup && !email.primary && !email.verified_at && emailLinkExpires(email.added_at) <= Date.now() / 1000,
      })) };
    });
  }

  async #addEmail(uuid: UUID, value: unknown): Promise<void> {
    const email = normalizeEmail(value);
    await this.source.transaction(async (manager) => {
      await manager.query("SET LOCAL lock_timeout = '5s'");
      const account = await this.owner(manager, uuid, true);
      const emails = await this.currentEmails(manager, account);
      const previous = emails.find((row) => row.normalized_email === email);
      if (previous) {
        if (previous.primary || previous.signup || previous.verified_at) {
          throw new ConflictException('This email address is already on your account.');
        }
        if (emailLinkExpires(previous.added_at) > Date.now() / 1000) {
          throw new ConflictException('A verification link is already active for this address.');
        }
        await manager.query('UPDATE accounts.account_email SET deleted_at=now() WHERE id=$1', [previous.id]);
      } else if (emails.length >= maxEmailAddresses) {
        throw new ConflictException('This account has reached its email address limit.');
      }
      const [added] = await manager.query(
        `INSERT INTO accounts.account_email (account_id,normalized_email,added_at) VALUES ($1,$2,now())
         ON CONFLICT (normalized_email) WHERE deleted_at IS NULL DO NOTHING RETURNING uuid,added_at`, [account.id, email],
      ) as Pick<EmailRow, 'uuid' | 'added_at'>[];
      if (!added) throw new ConflictException('This email address is unavailable.');
      // Roll back the assignment if SMTP fails, so the same request can be retried.
      await this.mailer.send(email, createEmailToken(added.uuid, added.added_at), 'additional-email');
    });
  }

  async verifyEmail(token: unknown): Promise<void> {
    const uuid = readEmailToken(token);
    await this.source.transaction(async (manager) => {
      const [owner] = await manager.query(
        `SELECT a.id FROM accounts.account a JOIN accounts.account_email e ON e.account_id=a.id
         WHERE e.uuid=$1 AND a.status IN ('pending','active') FOR UPDATE OF a`, [uuid],
      ) as { id: number }[];
      if (!owner) throw new GoneException('This verification link is invalid or expired.');
      const [email] = await manager.query(
        `SELECT id,verified_at FROM accounts.account_email WHERE uuid=$1 AND account_id=$2 AND deleted_at IS NULL`,
        [uuid, owner.id],
      ) as Pick<EmailRow, 'id' | 'verified_at'>[];
      if (!email) throw new GoneException('This verification link is invalid or expired.');
      if (!email.verified_at) await manager.query('UPDATE accounts.account_email SET verified_at=now() WHERE id=$1', [email.id]);
    });
  }

  async #makePrimary(uuid: UUID, emailUuid: UUID): Promise<void> {
    await this.source.transaction(async (manager) => {
      const account = await this.owner(manager, uuid, true);
      const [email] = await manager.query(
        `SELECT id,verified_at FROM accounts.account_email WHERE account_id=$1 AND uuid=$2 AND deleted_at IS NULL`,
        [account.id, emailUuid],
      ) as Pick<EmailRow, 'id' | 'verified_at'>[];
      if (!email) throw new NotFoundException('Email address not found.');
      if (email.id === account.primary_email_id) return;
      if (!email.verified_at) throw new ConflictException('Verify this email address before making it primary.');
      await manager.query(
        'UPDATE accounts.account SET primary_email_id=$2,updated_at=now(),version=version+1 WHERE id=$1',
        [account.id, email.id],
      );
    });
  }
}
