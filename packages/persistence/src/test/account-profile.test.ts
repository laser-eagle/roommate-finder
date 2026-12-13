import { sqlPage } from '../runtime/sql-safety.js';
import { openOwner } from './nest-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {postgresFixture,uuid} from './helpers.js';
import {errorCode} from './errors.js';

test('internal account creation requires one role-independent personal profile and is retryable', {timeout:30000}, async()=>{
  const pg=await postgresFixture();
  let profiles,accounts;
  try {
    const {AccountProvisioner}=await import('../../../../services/accounts/dist/registration/account-provisioner.js');
    profiles=await openOwner('profiles',{POSTGRES_RUNTIME_URL:pg.url});
    accounts=await openOwner('accounts',{POSTGRES_RUNTIME_URL:pg.url});
    const {PersonalProfileRepository}=await import('../../../../services/profiles/dist/persistence/postgresql/repositories/personal_profile.repository.js');
    const profileOperations=profiles.application.get(PersonalProfileRepository);
    const provisioner=new AccountProvisioner(accounts.source(),profileOperations);
    const input={account_uuid:uuid(),email_uuid:uuid(),email_address:' Person@Example.Test '};
    const {account,personalProfileUuid}=await provisioner.createPending(input);
    const profile=await profiles.source().getRepository('personal_profile').findOneBy({account_uuid:input.account_uuid});
    assert.equal(personalProfileUuid,profile.uuid);
    assert.equal(profile.account_uuid,input.account_uuid);
    assert.equal(profile.full_name,null);
    assert.equal(account.status,'pending');
    assert.equal((await accounts.source().getRepository('account_email').findOneBy({uuid:input.email_uuid})).normalized_email,'person@example.test');
    await profiles.source().getRepository('personal_profile').update({uuid:profile.uuid},{full_name:'Person Name'}).then(result=>result.affected===1);
    await accounts.source().getRepository('account').update({uuid:input.account_uuid},{status:'active'}).then(result=>result.affected===1);
    const retry=await provisioner.createPending(input);
    assert.equal(retry.personalProfileUuid,profile.uuid);
    assert.equal(retry.account.status,'active');
    assert.equal((await profileOperations.ensureForAccount(input.account_uuid)).full_name,'Person Name');
    assert.equal((await profiles.source().getRepository('personal_profile').find({...sqlPage(profiles.source().getRepository('personal_profile')),where:{account_uuid:input.account_uuid}})).length,1);
    for (const role of ['renter','landlord']) await accounts.source().getRepository('account_role').insert({account_id:account.id,role_code:role,status:'active',assigned_at:new Date()});
    assert.equal((await provisioner.createPending(input)).personalProfileUuid,profile.uuid);
    await assert.rejects(pg.db.query(`INSERT INTO profiles.personal_profile (account_uuid,interests,schema_version,version)
      VALUES ($1,'[]',1,1)`,[input.account_uuid]),e=>errorCode(e)==='23505');
    await assert.rejects(provisioner.createPending({...input,email_address:'different@example.test'}),/conflicts/);
    const failedId=uuid();
    const unavailable=new AccountProvisioner(accounts.source(),{ensureForAccount:async()=>{throw new Error('Profiles unavailable');}});
    await assert.rejects(unavailable.createPending({...input,account_uuid:failedId}),/Profiles unavailable/);
    assert.equal(await accounts.source().getRepository('account').findOneBy({uuid:failedId}),null);
    const mismatch=new AccountProvisioner(accounts.source(),{ensureForAccount:async()=>({uuid:uuid(),account_uuid:uuid()})});
    await assert.rejects(mismatch.createPending({...input,account_uuid:failedId}),/mismatched/);
    assert.equal(await accounts.source().getRepository('account').findOneBy({uuid:failedId}),null);
    const collision={account_uuid:uuid(),email_uuid:uuid(),email_address:input.email_address};
    await assert.rejects(provisioner.createPending(collision),e=>errorCode(e)==='23505');
    assert.equal(await accounts.source().getRepository('account').findOneBy({uuid:collision.account_uuid}),null);
    assert.equal(await accounts.source().getRepository('account_email').findOneBy({uuid:collision.email_uuid}),null);
    const reserved=await profileOperations.ensureForAccount(collision.account_uuid);
    const recovered=await provisioner.createPending({...collision,email_address:'recovered@example.test'});
    assert.equal(recovered.personalProfileUuid,reserved.uuid);
  } finally {
    if (accounts) await accounts.close();
    if (profiles) await profiles.close();
    await pg.close();
  }
});
