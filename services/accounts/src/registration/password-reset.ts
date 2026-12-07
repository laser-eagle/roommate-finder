import { BadRequestException, GoneException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Code, ConnectError } from '@connectrpc/connect';
import { validRegistrationPassword } from '@roommate-contracts/accounts';
import type { VerifiedContext } from '@roommate/service-runtime/request-context';
import { createHash, randomBytes } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { ActivationMailer } from '../email/activation-mailer.js';
import { normalizeEmail } from '../email/email-address.js';
import { AuthenticationClient } from './authentication-client.js';

const primaryEmail = `SELECT a.uuid AS account_uuid, e.uuid AS email_uuid, e.normalized_email
  FROM accounts.account a JOIN accounts.account_email e ON e.id=a.primary_email_id AND e.account_id=a.id
  WHERE a.status IN ('active','pending') AND e.deleted_at IS NULL`;

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function invalidLink() {
  return new GoneException('This password reset link is invalid or expired.');
}

@Injectable()
export class PasswordReset {
  private readonly deliveries = new Set<string>();
  private readonly logger = new Logger(PasswordReset.name);

  constructor(@InjectDataSource('accounts') private readonly source: DataSource,
    private readonly authentication: AuthenticationClient, private readonly mailer: ActivationMailer) {}

  request(body: { email?: unknown } | null, context: VerifiedContext) {
    const email = normalizeEmail(body?.email);
    if (this.deliveries.has(email)) return;
    if (this.deliveries.size >= 32) throw new ServiceUnavailableException('Try again shortly.');
    // Acknowledge before lookup or SMTP so response timing does not expose registered addresses.
    this.deliveries.add(email);
    void this.deliver(email, context)
      .catch(() => this.logger.error('Password reset email delivery failed.'))
      .finally(() => this.deliveries.delete(email));
  }

  private async deliver(email: string, context: VerifiedContext) {
    const [address] = await this.source.query(primaryEmail + ' AND e.normalized_email=$1', [email]);
    if (!address) return;
    const token = address.email_uuid + '.' + randomBytes(32).toString('base64url');
    if (await this.authentication.issuePasswordReset(address.account_uuid, digest(token), context)) {
      await this.mailer.send(address.normalized_email, token, 'password-reset');
    }
  }

  async complete(body: { token?: unknown; password?: unknown } | null, context: VerifiedContext) {
    const token = body?.token;
    const password = body?.password;
    const match = typeof token === 'string' && /^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.[A-Za-z0-9_-]{43}$/.exec(token);
    if (!match || typeof token !== 'string') throw invalidLink();
    if (typeof password !== 'string' || !validRegistrationPassword(password)) {
      throw new BadRequestException('Use 15 to 128 characters for your password.');
    }
    await this.source.transaction(async db => {
      // Keep the recipient eligible and primary until Authentication commits the change.
      const [address] = await db.query(primaryEmail + ' AND e.uuid=$1 FOR SHARE OF a,e', [match[1]]);
      if (!address) throw invalidLink();
      try {
        await this.authentication.resetPassword(address.account_uuid, digest(token), password, context);
      } catch (error) {
        if (error instanceof ConnectError && error.code === Code.FailedPrecondition) throw invalidLink();
        throw new ServiceUnavailableException('Password reset is temporarily unavailable.');
      }
    });
  }
}
