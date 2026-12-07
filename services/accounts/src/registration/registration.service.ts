import type { VerifiedContext } from '@roommate/service-runtime/request-context';
import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, QueryRunner } from 'typeorm';
import { createHash, randomUUID, type UUID } from 'node:crypto';
import { Code, ConnectError } from '@connectrpc/connect';
import {
  create,
  fromJson,
  publicRegistrationRoles,
  RegistrationRequestSchema,
  RegistrationResponseSchema,
  validRegistrationPassword,
} from '@roommate-contracts/accounts';
import type { RegistrationRequest as RegistrationRecord } from '../persistence/postgresql/models/registration_request.js';
import { AccountProvisioner } from './account-provisioner.js';
import { ProfilesClient } from '../profiles/profiles-client.js';
import { AuthenticationClient } from './authentication-client.js';
import { EmailActivation } from './email-activation.js';
import { normalizeEmail } from '../email/email-address.js';
import type { Account } from '../persistence/postgresql/models/account.js';

const publicRoles = new Set<string>(publicRegistrationRoles);
type RegistrationDetails = { email: string; fullName: string; roles: string[] };

function registrationDetails(email: unknown, fullName: unknown, roles: unknown = []): RegistrationDetails {
  if (typeof email !== 'string' || typeof fullName !== 'string') throw new BadRequestException('Invalid registration details.');
  const normalizedEmail = normalizeEmail(email);
  const name = fullName.trim();
  if (!name || name.length > 200)
    throw new BadRequestException(
      'Full name must contain 1 to 200 characters.',
    );
  if (
    !Array.isArray(roles) ||
    roles.length > publicRoles.size ||
    roles.some((role) => typeof role !== 'string' || !publicRoles.has(role))
  )
    throw new BadRequestException('Select supported registration roles.');
  return { email: normalizedEmail, fullName: name, roles: [...new Set<string>(roles)].sort() };
}

@Injectable()
export class RegistrationService {
  constructor(
    @InjectDataSource('accounts') private readonly source: DataSource,
    private readonly profiles: ProfilesClient,
    private readonly authentication: AuthenticationClient,
    private readonly activation: EmailActivation,
  ) {}

  async register(body: unknown, idempotencyKey: unknown, context: VerifiedContext) {
    if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey)) {
      throw new BadRequestException('A valid Idempotency-Key header is required.');
    }
    let input;
    try {
      input = fromJson(RegistrationRequestSchema, body as never);
    } catch {
      throw new BadRequestException('Invalid registration payload.');
    }
    if (!validRegistrationPassword(input.password)) throw new BadRequestException('Password must contain 15 to 128 Unicode characters.');
    const details = registrationDetails(input.email, input.fullName, input.roles);
    return this.provision(context, details, idempotencyKey, 'password_credential', async (account, registration) => {
      await this.authentication.ensurePasswordCredential(account, registration, input.password, context);
    });
  }

  async registerOAuth(body: unknown, context: VerifiedContext) {
    const input = body as { provider?: unknown; subject?: unknown; email?: unknown; fullName?: unknown; roles?: unknown } | null;
    if (input?.provider !== 'google' || typeof input.subject !== 'string' || !input.subject.trim() || input.subject.length > 255) {
      throw new BadRequestException('Invalid OAuth signup identity.');
    }
    const subject = input.subject;
    const details = registrationDetails(input.email, input.fullName, input.roles);
    const key = `google:${createHash('sha256').update(subject).digest('hex')}`;
    return this.provision(context, details, key, 'oauth_identity', (account, registration) => {
      return this.authentication.ensureOAuthIdentity(account, registration, 'google', subject, context);
    });
  }

  private async provision(
    context: VerifiedContext,
    input: RegistrationDetails,
    key: string,
    credentialStep: 'password_credential' | 'oauth_identity',
    createCredential: (account: UUID, registration: UUID) => Promise<void>,
  ) {
    const hash = createHash('sha256').update(JSON.stringify([input.email, input.fullName, input.roles])).digest('hex');
    const runner = this.source.createQueryRunner();
    const lock = `accounts:registration:${key}`;
    let locked = false;
    try {
      // A session lock prevents simultaneous retries and releases on process loss.
      locked = (
        await runner.query(
          'SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked',
          [lock],
        )
      )[0].locked;
      if (!locked)
        throw new ConflictException(
          'Registration is already in progress; retry with the same key.',
        );
      const record = await this.reserve(runner, input, key, hash);
      if (record.status === 'completed') throw new ConflictException('Registration has already been activated.');
      if (record.payload_hash !== hash)
        throw new ConflictException(
          'Idempotency key was used with different registration details.',
        );
      if (
        record.expires_at <= new Date() ||
        ['expired', 'cancelled'].includes(record.status)
      )
        throw new GoneException(
          'Registration request expired or was cancelled.',
        );
      let step='account_and_profile';
      let account: Account;
      let personalProfileUuid: UUID;
      await this.startStep(runner,record.id,step);
      try {
        ({ account, personalProfileUuid } = await new AccountProvisioner(
          this.source,
          { ensureForAccount: (uuid, name) => this.profiles.ensureForAccount(uuid, name, context) },
        ).createPending(
          {
            account_uuid: record.account_uuid,
            email_uuid: record.email_uuid,
            email_address: input.email,
          },
          input.fullName,
        ));
        await runner.startTransaction();
        try {
          for (const role of input.roles)
            await runner.query(
              `INSERT INTO accounts.account_role (account_id,role_code,status,assigned_at)
            VALUES ($1,$2,'pending',now()) ON CONFLICT (account_id,role_code) DO NOTHING`,
              [account.id, role],
            );
          await runner.query(
            "UPDATE accounts.provisioning_step SET status='completed',account_id=$2,error_code=NULL,updated_at=now() WHERE registration_id=$1 AND step_name='account_and_profile'",
            [record.id, account.id],
          );
          await runner.query(
            "UPDATE accounts.registration_request SET status='provisioning' WHERE id=$1 AND status<>'completed'",
            [record.id],
          );
          await runner.commitTransaction();
        } catch (error) {
          await runner.rollbackTransaction();
          throw error;
        }
        step=credentialStep;
        await this.startStep(runner,record.id,step);
        await createCredential(account.uuid,record.uuid);
        await runner.query(
          "UPDATE accounts.provisioning_step SET status='completed',account_id=$2,error_code=NULL,updated_at=now() WHERE registration_id=$1 AND step_name=$3",
          [record.id,account.id,step],
        );
      } catch (error) {
        const code=error instanceof ConnectError
          ? (step===credentialStep?'AUTH_PROVISIONING_FAILED':'PROFILES_UNAVAILABLE')
          : 'PROVISIONING_FAILED';
        await runner.query(
          "UPDATE accounts.provisioning_step SET status='failed',error_code=$2,updated_at=now() WHERE registration_id=$1 AND step_name=$3 AND status<>'completed'",
          [record.id,code,step],
        );
        if (error instanceof ConnectError) {
          if (error.code===Code.AlreadyExists || error.code===Code.Aborted) {
            throw new ConflictException('Registration conflicts with existing provisioning state; retry unchanged details.');
          }
          if (error.code===Code.InvalidArgument) throw new BadRequestException('Invalid registration details.');
          throw new ServiceUnavailableException('Registration dependency unavailable; retry with the same idempotency key and password.');
        }
        if (
          typeof error === 'object' &&
          error &&
          'code' in error &&
          error.code === '23505'
        )
          throw new ConflictException(
            'Registration conflicts with an existing account.',
          );
        throw new InternalServerErrorException(
          'Registration could not be provisioned; retry with the same idempotency key.',
        );
      }
      await this.activation.sendOnce(runner, record);
      return create(RegistrationResponseSchema, {
        uuid: record.uuid,
        accountUuid: account.uuid,
        personalProfileUuid,
        status: 'pending_activation',
      });
    } finally {
      try {
        if (locked)
          await runner.query(
            'SELECT pg_advisory_unlock(hashtextextended($1,0))',
            [lock],
          );
      } finally {
        await runner.release();
      }
    }
  }

  private async startStep(runner:QueryRunner,registrationId:number,step:string):Promise<void> {
    await runner.query(`INSERT INTO accounts.provisioning_step (registration_id,step_name,operation_key,status,attempt_count,updated_at)
      VALUES ($1,$2,$3,'running',1,now()) ON CONFLICT (registration_id,step_name)
      DO UPDATE SET status='running',attempt_count=accounts.provisioning_step.attempt_count+1,error_code=NULL,updated_at=now()
      WHERE accounts.provisioning_step.status<>'completed'`,
      [registrationId,step,`${registrationId}:${step}`]);
  }

  private async reserve(
    runner: QueryRunner,
    input: RegistrationDetails,
    key: string,
    hash: string,
  ): Promise<RegistrationRecord> {
    const found = await runner.query(
      'SELECT * FROM accounts.registration_request WHERE idempotency_key=$1',
      [key],
    );
    if (found.length) return found[0];
    const ttl = Number(process.env.REGISTRATION_TTL_SECONDS ?? 86400);
    if (!Number.isInteger(ttl) || ttl < 60 || ttl > 604800)
      throw new ServiceUnavailableException(
        'Registration expiry configuration is invalid.',
      );
    const registrationUuid = randomUUID(),
      now = new Date();
    await runner.startTransaction();
    try {
      const [record] = await runner.query(
        `INSERT INTO accounts.registration_request
        (uuid,idempotency_key,normalized_email,payload_hash,email_uuid,status,account_uuid,created_at,expires_at)
        VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8) RETURNING *`,
        [
          registrationUuid,
          key,
          input.email,
          hash,
          randomUUID(),
          randomUUID(),
          now,
          new Date(now.getTime() + ttl * 1000),
        ],
      );
      for (const role of input.roles)
        await runner.query(
          'INSERT INTO accounts.requested_role (registration_id,role_code) VALUES ($1,$2)',
          [record.id, role],
        );
      await runner.commitTransaction();
      return record;
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    }
  }
}
