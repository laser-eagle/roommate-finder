import { sqlPage } from '../runtime/sql-safety.js';
import { openOwner } from './nest-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { postgresFixture, uuid } from './helpers.js';
import { errorCode } from './errors.js';
import { provisionPostgres } from '../schema/postgresql.js';

test('personal history and compatibility answers enforce relational ownership and edition boundaries', {timeout:30000}, async () => {
  const pg=await postgresFixture();
  try {
    const plan=pg.plans.find(p=>p.service==='profiles');
    const source=await pg.openSource(plan);
    const accountUuid=uuid();
    await source.query(`INSERT INTO profiles.personal_profile (uuid,account_uuid,full_name,interests,schema_version,version)
      VALUES ($1,$1,'Person Name','[]',1,1)`,[accountUuid]);
    const [{id}]=await source.query('SELECT id FROM profiles.personal_profile WHERE uuid=$1',[accountUuid]);
    const ownerName='profiles';
    const handle=await openOwner(ownerName,{POSTGRES_RUNTIME_URL:pg.url});
    try {
      const sql=handle.source();
      const education=await sql.getRepository('profile_education').save({uuid:uuid(),personal_profile_id:id,institution_name:'Example University',qualification:'BSc',field_of_study:'Computer Science',started_on:'2020-09-01',ended_on:'2024-06-01'});
      assert.equal(education.version,1);
      assert.equal(education.is_current,false);
      assert.ok(education.created_at instanceof Date);
      await sql.getRepository('profile_education').insert({uuid:uuid(),personal_profile_id:id,institution_name:'Training College',is_current:true});
      assert.equal((await sql.getRepository('profile_education').find({...sqlPage(sql.getRepository('profile_education')),where:{personal_profile_id:id}})).length,2);
      await assert.rejects(sql.getRepository('profile_education').insert({uuid:uuid(),personal_profile_id:999999,institution_name:'Orphan'}),e=>errorCode(e)==='23503');
      const work={uuid:uuid(),personal_profile_id:id,organization_name:'Example Org',job_title:'Engineer',employment_type:'permanent' as const,started_on:'2024-07-01',is_current:true};
      await sql.getRepository('profile_employment').insert(work);
      await assert.rejects(sql.getRepository('profile_employment').insert({...work,uuid:uuid(),ended_on:'2025-01-01'}),e=>errorCode(e)==='23514');
      await assert.rejects(sql.getRepository('profile_employment').insert({...work,uuid:uuid(),is_current:false,ended_on:'2023-01-01'}),e=>errorCode(e)==='23514');
      await assert.rejects(sql.getRepository('profile_employment').insert({...work,uuid:uuid(),job_title:'  '}),e=>errorCode(e)==='23514');
      assert.equal(await sql.getRepository('profile_education').update({...{id:education.id},...{version:1}},{qualification:'Updated',version:2,updated_at:new Date()}).then(result=>result.affected===1),true);
      assert.equal(await sql.getRepository('profile_education').update({...{id:education.id},...{version:1}},{qualification:'Stale'}).then(result=>result.affected===1),false);
      for (const edition of ['1','2']) {
        await sql.getRepository('compatibility_questionnaire').insert({questionnaire_version:edition,title:'Shared living'});
        await sql.getRepository('compatibility_question').insert({questionnaire_version:edition,question_code:'sleep',prompt:'Preferred quiet hours?',category:'routine',position:0,is_required:true});
        await sql.getRepository('compatibility_option').insert({questionnaire_version:edition,question_code:'sleep',option_code:'early',label:'Early evening',position:0});
      }
      await sql.getRepository('compatibility_question').insert({questionnaire_version:'1',question_code:'guests',prompt:'Guest preference?',category:'social',position:1});
      await sql.getRepository('compatibility_option').insert({questionnaire_version:'1',question_code:'guests',option_code:'often',label:'Often',position:0});
      await sql.getRepository('compatibility_profile').insert({account_uuid:accountUuid,questionnaire_version:'1',schema_version:'1',version:'1'});
      const {id:compatibilityId}=await sql.getRepository('compatibility_profile').findOneByOrFail({account_uuid:accountUuid});
      const answer={compatibility_profile_id:compatibilityId,questionnaire_version:'1',question_code:'sleep',option_code:'early'};
      await sql.getRepository('compatibility_answer').insert(answer);
      assert.equal((await sql.getRepository('compatibility_answer').findOneBy({compatibility_profile_id:compatibilityId,question_code:'sleep'}))!.option_code,'early');
      await assert.rejects(sql.getRepository('compatibility_answer').insert(answer),e=>errorCode(e)==='23505');
      await assert.rejects(sql.getRepository('compatibility_answer').update({compatibility_profile_id:compatibilityId,question_code:'sleep'},{option_code:'often'}).then(result=>result.affected===1),e=>errorCode(e)==='23503');
      await assert.rejects(sql.getRepository('compatibility_answer').update({compatibility_profile_id:compatibilityId,question_code:'sleep'},{questionnaire_version:'2'}).then(result=>result.affected===1),e=>errorCode(e)==='23503');
      await assert.rejects(sql.getRepository('compatibility_profile').update({id:compatibilityId},{questionnaire_version:'2'}).then(result=>result.affected===1),e=>errorCode(e)==='23503');
      await assert.rejects(sql.getRepository('personal_profile').delete({id}),e=>['23503','23001'].includes(String(errorCode(e))));
      await assert.rejects(sql.transaction(async tx=>{
        await tx.getRepository('compatibility_answer').delete({compatibility_profile_id:compatibilityId,question_code:'sleep'});
        throw new Error('abort');
      }),/abort/);
      assert.ok(await sql.getRepository('compatibility_answer').findOneBy({compatibility_profile_id:compatibilityId,question_code:'sleep'}));
    } finally {await handle.close();}
    await provisionPostgres(source,plan);
    await source.query('SET ROLE roommate_profiles_runtime');
    await source.query('SELECT * FROM profiles.compatibility_question');
    await assert.rejects(source.query("UPDATE profiles.compatibility_question SET prompt='Changed'"),e=>errorCode(e)==='42501');
    await source.query('RESET ROLE');
  } finally {await pg.close();}
});
