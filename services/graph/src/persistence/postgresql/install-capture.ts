import type { QueryRunner } from 'typeorm';
import { createHash } from 'node:crypto';
import { fields, mappings } from '../mappings.js';
import grant from './provision-runtime.js';
import { enqueue } from '../queue-sql.js';

// Retire only triggers and column grants installed for the previous projection.
const previousSources = [
  ['organizations.organization', 'Organization', 'organization_id'],
  ['organizations.organization_member', 'Membership', 'membership_id,account_id,organization_id,status,ended_at'],
  ['listings.property', 'Property', 'property_id,organization_id_ref'],
];

async function retirePreviousCapture(runner: QueryRunner) {
  for (const [table, kind, columns] of previousSources) {
    const fn = 'graph.capture_' + kind.toLowerCase();
    const triggers: { tgname: string }[] = await runner.query(`SELECT tgname FROM pg_trigger
      WHERE tgrelid=to_regclass($1) AND tgfoid=to_regproc($2) AND tgname IN ('graph_capture','graph_truncate')`, [table, fn]);
    for (const { tgname } of triggers) await runner.query(`DROP TRIGGER ${tgname} ON ${table}`);
    if (triggers.length) {
      await runner.query(`DROP FUNCTION ${fn}(); REVOKE SELECT (${columns}) ON ${table} FROM roommate_graph_runtime`);
    }
  }
  await runner.query("DELETE FROM graph.work WHERE kind IN ('Organization','Membership','Property','Listing')");
  await runner.query("DELETE FROM graph.checkpoint WHERE stream IN ('sql/Organization','sql/Membership','sql/Property','listing')");
}

// Called by schema setup after all source owners exist, with schema-admin credentials.
export default async function install(runner: QueryRunner) {
  await grant(runner);
  await retirePreviousCapture(runner);
  for (const m of mappings.filter(m => m.table)) {
    const schema = m.table!.split('.')[0];
    const columns = fields(m);
    await runner.query(`GRANT USAGE ON SCHEMA ${schema} TO roommate_graph_runtime;
      GRANT SELECT (${columns.join(',')}) ON ${m.table} TO roommate_graph_runtime`);
    const fn = 'graph.capture_' + m.kind.toLowerCase();
    const put = (record: string) => enqueue.replace('$1', "'" + m.kind + "'").replace('$2', record + '.' + m.id);
    const definition = `CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql
      SECURITY DEFINER SET search_path=pg_catalog AS $capture$
      BEGIN
        IF TG_OP='TRUNCATE' THEN
          UPDATE graph.work SET pending=true, revision=revision+1, available_at=clock_timestamp()
            WHERE kind='${m.kind}';
        ELSIF TG_OP='DELETE' THEN ${put('OLD')};
        ELSIF TG_OP='INSERT' THEN ${put('NEW')};
        ELSE
          IF ROW(${columns.map(c => 'OLD.'+c)}) IS NOT DISTINCT FROM ROW(${columns.map(c => 'NEW.'+c)}) THEN RETURN NULL; END IF;
          IF OLD.${m.id} <> NEW.${m.id} THEN ${put('OLD')}; END IF;
          ${put('NEW')};
        END IF;
        RETURN NULL;
      END $capture$;
      REVOKE ALL ON FUNCTION ${fn}() FROM PUBLIC;
      CREATE OR REPLACE TRIGGER graph_capture AFTER INSERT OR UPDATE OR DELETE ON ${m.table}
        FOR EACH ROW EXECUTE FUNCTION ${fn}();
      CREATE OR REPLACE TRIGGER graph_truncate AFTER TRUNCATE ON ${m.table}
        FOR EACH STATEMENT EXECUTE FUNCTION ${fn}()`;
    const signature = createHash('sha256').update(JSON.stringify(['labeled-resources', m, definition])).digest('hex');
    const stream = 'sql/' + m.kind;
    const [installed] = await runner.query(`SELECT 1 FROM graph.checkpoint WHERE stream=$1 AND token=$2
      AND (SELECT count(*) FROM pg_trigger WHERE tgrelid=$3::regclass AND tgfoid=to_regproc($4)
        AND tgname IN ('graph_capture','graph_truncate') AND tgenabled IN ('O','A'))=2`,
      [stream, signature, m.table, fn]);
    if (installed) continue;
    await runner.query(definition);
    // The trigger DDL and this snapshot share a transaction. Source writes cannot fall between them.
    await runner.query(`INSERT INTO graph.work(kind,id) SELECT '${m.kind}', ${m.id} FROM ${m.table}
      ON CONFLICT(kind,id) DO NOTHING`);
    await runner.query(`UPDATE graph.work SET pending=true, revision=revision+1, available_at=clock_timestamp(),
      queued_at=CASE WHEN pending THEN queued_at ELSE clock_timestamp() END WHERE kind=$1`, [m.kind]);
    await runner.query(`INSERT INTO graph.checkpoint(stream,token) VALUES ($1,$2) ON CONFLICT(stream)
      DO UPDATE SET token=excluded.token,observed_at=clock_timestamp()`, [stream,signature]);
  }
}
