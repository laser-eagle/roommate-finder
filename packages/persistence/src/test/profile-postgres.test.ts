
import { openOwner } from './nest-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { postgresFixture, uuid } from './helpers.js';
import { errorCode } from './errors.js';

test('profiles own full names and relational data with exact money and no Mongo runtime', { timeout:30000 }, async () => {
  const pg = await postgresFixture();
  try {
    const source = await pg.openSource(pg.plans.find(p => p.service === 'profiles'));
    const account=uuid(), unnamed=uuid();
    await source.query(`INSERT INTO profiles.personal_profile
      (uuid,account_uuid,full_name,interests,schema_version,version)
      VALUES ($1,$1,'Full Name','[]',1,1),($2,$2,null,'[]',1,1)`,[account,unnamed]);
    const [profile] = await source.query('SELECT * FROM profiles.personal_profile WHERE account_uuid=$1',[account]);
    assert.equal(profile.full_name,'Full Name');
    assert.ok(profile.created_at instanceof Date);
    assert.ok(profile.updated_at instanceof Date);
    await assert.rejects(source.query("UPDATE profiles.personal_profile SET full_name='   '"),e => errorCode(e) === '23514');
    await assert.rejects(source.query("UPDATE profiles.personal_profile SET updated_at=created_at - interval '1 second'"),e => errorCode(e) === '23514');
    await assert.rejects(source.query(`INSERT INTO profiles.saved_profile (owner_account_uuid,subject_account_uuid,labels,saved_at)
      VALUES ($1,$2,'{}',now())`,[account,unnamed]),e => errorCode(e) === '23514');

    assert.equal('display_name' in profile,false);
    assert.equal((await source.query('SELECT full_name FROM profiles.personal_profile WHERE account_uuid=$1',[unnamed]))[0].full_name,null);
    await source.query(`INSERT INTO profiles.housing_preference
      (uuid,account_uuid,budget_max_minor,move_in_date,currency,preferred_locations,room_types,essential_amenities,schema_version,version)
      VALUES ($1,$1,9007199254740993,'2026-12-01','USD','[]','[]','[]',1,1)`,[account]);
    const [housing] = await source.query('SELECT budget_max_minor, move_in_date::text AS move_in_date FROM profiles.housing_preference');
    assert.equal(housing.budget_max_minor,'9007199254740993');
    assert.equal(housing.move_in_date,'2026-12-01');
    assert.equal((await source.query("SELECT column_name FROM information_schema.columns WHERE table_schema='accounts' AND table_name='account' AND column_name='full_name'")).length,0);
    await assert.rejects(source.query('UPDATE profiles.housing_preference SET budget_min_minor=201,budget_max_minor=200'),e => errorCode(e) === '23514');
    await assert.rejects(source.query("UPDATE profiles.personal_profile SET interests='{}'"),e => errorCode(e) === '23514');
    await assert.rejects(source.query('UPDATE profiles.personal_profile SET account_uuid=$1 WHERE account_uuid=$2',[account,unnamed]),e => errorCode(e) === '23505');
    await source.destroy();
    const ownerName='profiles';
    const profiles = await openOwner(ownerName,{ POSTGRES_RUNTIME_URL:pg.url });
    try {
      assert.equal('mongodb' in profiles,false);
      const actual = await profiles.source().getRepository('personal_profile').findOneBy({ uuid:account });
      assert.equal(actual!.full_name,'Full Name');
      assert.equal('display_name' in actual!,false);
    } finally { await profiles.close(); }
  } finally { await pg.close(); }
});
