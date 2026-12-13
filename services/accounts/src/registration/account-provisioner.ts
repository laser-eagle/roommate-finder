import type { UUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import AccountEntity from '../persistence/postgresql/entities/account.entity.js';
import AccountEmailEntity from '../persistence/postgresql/entities/account_email.entity.js';
import type { Account } from '../persistence/postgresql/models/account.js';

export interface PersonalProfileProvisioning {
  ensureForAccount(accountUuid:UUID,fullName?:string):Promise<{uuid:UUID;account_uuid:UUID}>;
}
export interface PendingAccountInput {
  account_uuid:UUID;
  email_uuid:UUID;
  email_address:string;
}

/** Stable UUIDs coordinate services; numeric IDs are allocated inside Accounts. */
export class AccountProvisioner {
  constructor(private readonly source:DataSource,private readonly profiles:PersonalProfileProvisioning) {}

  async createPending(input:PendingAccountInput,fullName?:string):Promise<{account:Account;personalProfileUuid:UUID}> {
    const address=input.email_address.trim().toLowerCase();
    if (!address) throw new Error('An email address is required.');
    const profile=await this.profiles.ensureForAccount(input.account_uuid,fullName);
    if (profile.account_uuid!==input.account_uuid || !profile.uuid) throw new Error('Profiles returned a mismatched account association.');
    const account=await this.source.transaction(async manager=>{
      const accounts=manager.getRepository(AccountEntity),emails=manager.getRepository(AccountEmailEntity);
      const existing=await accounts.findOneBy({uuid:input.account_uuid});
      if (existing) {
        const email=await emails.findOneBy({uuid:input.email_uuid});
        if (email?.account_id!==existing.id || email.normalized_email!==address) {
          throw new Error('Account creation retry conflicts with existing records.');
        }
        return existing;
      }
      // Reserve the email's local ID to satisfy both deferred sides of the ownership FK.
      const [{id:emailId}]=await manager.query("SELECT nextval(pg_get_serial_sequence('accounts.account_email','id'))::integer AS id");
      const now=new Date();
      await accounts.insert({uuid:input.account_uuid,primary_email_id:emailId,status:'pending',created_at:now,updated_at:now,version:1});
      const created=await accounts.findOneByOrFail({uuid:input.account_uuid});
      // TypeORM omits generated columns on insert; explicitly use the reserved sequence value.
      await manager.query('INSERT INTO accounts.account_email (id,uuid,account_id,normalized_email,added_at) VALUES ($1,$2,$3,$4,$5)',
        [emailId,input.email_uuid,created.id,address,now]);
      return created;
    });
    return {account,personalProfileUuid:profile.uuid};
  }
}
