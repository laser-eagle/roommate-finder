import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Code, ConnectError } from '@connectrpc/connect';
import { parseUuid } from '@roommate/service-runtime/node';
import type { DataSource } from 'typeorm';
import type { UUID } from 'node:crypto';
import Principal from './persistence/postgresql/entities/auth_principal.entity.js';
import Credential from './persistence/postgresql/entities/password_credential.entity.js';
import Identity from './persistence/postgresql/entities/oauth_identity.entity.js';

function identifiers(account: string, registration: string): [UUID, UUID] {
  try {
    return [parseUuid(account), parseUuid(registration)];
  } catch {
    throw new ConnectError('Invalid registration reference.', Code.InvalidArgument);
  }
}

function conflict(): ConnectError {
  return new ConnectError('Registration conflicts with existing Authentication state.', Code.AlreadyExists);
}

@Injectable()
export class RegistrationPrincipal {
  constructor(@InjectDataSource('authentication') private readonly source: DataSource) {}

  async ensureOAuth(account: string, registration: string, provider: string, subject: string) {
    const [accountUuid, registrationUuid] = identifiers(account, registration);
    if (provider !== 'google' || !subject.trim() || subject.length > 255) {
      throw new ConnectError('Invalid OAuth identity.', Code.InvalidArgument);
    }
    return this.transact(async (manager) => {
      const [lock] = await manager.query(
        'SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS locked', [`auth:credentials:${accountUuid}`],
      );
      if (!lock.locked) throw new ConnectError('Credential provisioning is in progress.', Code.Aborted);

      const principals = manager.getRepository(Principal);
      const identities = manager.getRepository(Identity);
      const existing = await principals.findOneBy({ account_uuid: accountUuid });
      const identity = await identities.findOneBy({ provider, subject });
      if (existing || identity) {
        if (!identity || identity.principal_id !== existing?.id || identity.registration_uuid !== registrationUuid) throw conflict();
        return { accountUuid };
      }

      await principals.insert({ account_uuid: accountUuid, provisioning_status: 'pending', failed_login_count: 0, created_at: new Date() });
      const principal = await principals.findOneByOrFail({ account_uuid: accountUuid });
      await identities.insert({ principal_id: principal.id, registration_uuid: registrationUuid, provider, subject });
      return { accountUuid };
    });
  }

  async activate(account: string, registration: string) {
    const [accountUuid, registrationUuid] = identifiers(account, registration);
    return this.transact(async (manager) => {
      const principals = manager.getRepository(Principal);
      const principal = await principals.findOneBy({ account_uuid: accountUuid });
      if (!principal) throw conflict();

      const password = await manager.getRepository(Credential).existsBy({ principal_id: principal.id, registration_uuid: registrationUuid });
      const identity = await manager.getRepository(Identity).existsBy({ principal_id: principal.id, registration_uuid: registrationUuid });
      if (!password && !identity) throw conflict();

      await principals.update({ id: principal.id, provisioning_status: 'pending' }, { provisioning_status: 'ready' });
      return { accountUuid };
    });
  }

  private async transact<T>(operation: (manager: import('typeorm').EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.source.transaction(operation);
    } catch (error) {
      if (error instanceof ConnectError) throw error;
      if (typeof error === 'object' && error && 'code' in error && error.code === '23505') throw conflict();
      throw new ConnectError('Authentication registration unavailable.', Code.Unavailable);
    }
  }
}
