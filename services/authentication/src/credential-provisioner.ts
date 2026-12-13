import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { Code, ConnectError } from '@connectrpc/connect';
import { parseUuid } from '@roommate/service-runtime/node';
import { validRegistrationPassword } from '@roommate-contracts/accounts';
import Principal from './persistence/postgresql/entities/auth_principal.entity.js';
import Credential from './persistence/postgresql/entities/password_credential.entity.js';
import { PasswordHasher } from './password-hasher.js';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
@Injectable()
export class CredentialProvisioner {
  constructor(@InjectDataSource('authentication') private readonly source:DataSource,private readonly passwords:PasswordHasher) {}

  async ensure(accountUuid:string,registrationUuid:string,password:string,signal?:AbortSignal) {
    if (!uuid.test(accountUuid) || !uuid.test(registrationUuid) || !validRegistrationPassword(password)) {
      throw new ConnectError('Invalid credential provisioning input.',Code.InvalidArgument);
    }
    const account= parseUuid(accountUuid), registration=parseUuid(registrationUuid);
    const checkCancelled=()=>{
      if (signal?.aborted) throw new ConnectError('Request cancelled.',Code.Canceled);
    };
    checkCancelled();
    try {
      return await this.source.transaction(async manager=>{
        const [lock]=await manager.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS locked',[`auth:credentials:${account}`]);
        if (!lock.locked) throw new ConnectError('Credential provisioning is in progress.',Code.Aborted);
        const principals=manager.getRepository(Principal),credentials=manager.getRepository(Credential);
        const principal=await principals.findOneBy({account_uuid:account});
        const credential=principal ? await credentials.findOneBy({principal_id:principal.id}) : null;
        if (principal || credential) {
          // Registration cannot replace a credential, activate a principal, or reset login state.
          if (!principal || principal.provisioning_status!=='pending' || !credential ||
              credential.registration_uuid!==registration || credential.credential_version!==1 ||
              !await this.passwords.matches(password,credential.password_hash)) {
            throw new ConnectError('Credential provisioning conflicts with existing state.',Code.AlreadyExists);
          }
          checkCancelled();
          return {accountUuid:account,credentialVersion:credential.credential_version};
        }
        const passwordHash=await this.passwords.hash(password);
        checkCancelled();
        const now=new Date();
        await principals.insert({account_uuid:account,provisioning_status:'pending',failed_login_count:0,locked_until:null,created_at:now});
        const created=await principals.findOneByOrFail({account_uuid:account});
        await credentials.insert({principal_id:created.id,registration_uuid:registration,password_hash:passwordHash,changed_at:now,credential_version:1});
        return {accountUuid:account,credentialVersion:1};
      });
    } catch(error) {
      if (error instanceof ConnectError) throw error;
      if (typeof error==='object' && error && 'code' in error && error.code==='23505') {
        throw new ConnectError('Credential provisioning conflicts with existing state.',Code.AlreadyExists);
      }
      // Query failures can contain SQL parameters, including hashes. Never expose them.
      throw new ConnectError('Credential provisioning unavailable.',Code.Unavailable);
    }
  }
}
