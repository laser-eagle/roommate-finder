import type { DataSource } from 'typeorm';
import { QueryFailedError } from 'typeorm';
import type { Environment, SchemaPlan, Report } from './types.js';
import { pathToFileURL } from 'node:url';
import { postgresNamespace, contained } from './catalog.js';

export async function createPostgresSource(plan:SchemaPlan, url?:string):Promise<DataSource> {
  const module = await import(pathToFileURL(contained(plan.directory,plan.config.dataSource!)).href);
  return module.createDataSource(url);
}
function ownedSchema(source: DataSource, plan: SchemaPlan): string {
  if (!source.isInitialized) throw new Error('Initialize the service TypeORM DataSource first.');
  const schema = postgresNamespace(plan.service);
  if (source.options.type !== 'postgres' || source.options.schema !== schema || source.options.synchronize || source.options.migrationsRun || source.options.dropSchema || source.migrations.length) throw new Error('Unsafe TypeORM DataSource configuration.');
  if (source.entityMetadatas.some(entity => entity.schema !== schema)) throw new Error('Entity crosses a service namespace.');
  return schema;
}

/** Creates a fresh owned schema; never upgrades or resets an existing schema. */
export async function initializePostgres(source:DataSource, plan:SchemaPlan, report:Report = () => {}):Promise<void> {
  const schema = ownedSchema(source, plan);
  // Generate DDL before taking the transaction connection. CREATE SCHEMA below
  // still prevents executing it against any pre-existing or concurrently created schema.
  const sql = await source.driver.createSchemaBuilder().log();
  const runner = source.createQueryRunner();
  await runner.startTransaction();
  try {
    // Refuse an existing schema before making any changes.
    await runner.query("SET LOCAL lock_timeout = '5s'");
    await runner.query("SET LOCAL statement_timeout = '30s'");
    await runner.createSchema(schema, false);
    await runner.query(`REVOKE ALL ON SCHEMA "${schema}" FROM PUBLIC`);
    // Execute current entity DDL on this runner to commit tables, guards, and seeds together.
    for (const query of sql.upQueries) await runner.query(query.query, query.parameters);
    if (plan.config.bootstrap) {
      const module = await import(pathToFileURL(contained(plan.directory, plan.config.bootstrap)).href);
      await module.default(runner);
    }
    await runner.commitTransaction();
    report(schema);
  } catch (error) { await runner.rollbackTransaction(); throw error; }
  finally { await runner.release(); }
}

async function schemaExists(source: DataSource, schema: string): Promise<boolean> {
  const [row] = await source.query<{ present: boolean }[]>(
    'SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = $1) AS present', [schema],
  );
  return row.present;
}

export async function ensurePostgres(source: DataSource, plan: SchemaPlan, report: Report = () => {}): Promise<void> {
  const schema = ownedSchema(source, plan);
  if (!await schemaExists(source, schema)) {
    try {
      await initializePostgres(source, plan, report);
      return;
    } catch (error) {
      // Another local initializer can create the schema after the existence check.
      if (!(error instanceof QueryFailedError) ||
          (error.driverError.code !== '42P06' &&
            !(error.driverError.code === '23505' && error.driverError.constraint === 'pg_namespace_nspname_index')) ||
          !await schemaExists(source, schema)) throw error;
    }
  }

  const { upQueries } = await source.driver.createSchemaBuilder().log();
  if (upQueries.length) {
    const preview = upQueries.slice(0, 5).map(({ query }) => query.length > 300 ? query.slice(0, 300) + '…' : query);
    if (upQueries.length > preview.length) preview.push(`… and ${upQueries.length - preview.length} more.`);
    throw new Error(`PostgreSQL schema ${schema} differs from its current entity definitions. TypeORM proposes:\n${preview.join('\n')}`);
  }
}
export async function provisionPostgres(source:DataSource,plan:SchemaPlan):Promise<void> {
  const module = await import(pathToFileURL(contained(plan.directory,'postgresql/provision-runtime.js')).href);
  const runner = source.createQueryRunner();
  await runner.startTransaction();
  try { await module.default(runner); await runner.commitTransaction(); }
  catch (error) { await runner.rollbackTransaction(); throw error; }
  finally { await runner.release(); }
}

/** Installs explicitly declared integrations once all selected owner schemas exist. */
export async function finishPostgresSetup(plan: SchemaPlan, url: string) {
  const hook = await import(pathToFileURL(contained(plan.directory, plan.config.afterInitialize!)).href);
  const source = await createPostgresSource(plan, url);
  await source.initialize();
  try {
    await source.transaction(manager => hook.default(manager.queryRunner!));
  } finally { await source.destroy(); }
}
export async function postgres(plan:SchemaPlan, action:'init' | 'ensure' | 'grant-runtime', env:Environment, report:Report) {
  if (!env.POSTGRES_URL) throw new Error('POSTGRES_URL is required.');
  const source = await createPostgresSource(plan,env.POSTGRES_URL);
  await source.initialize();
  try {
    if (action === 'grant-runtime') { await provisionPostgres(source,plan); return {runtimeRole:`roommate_${plan.config.namespace}_runtime`}; }
    if (action === 'ensure') await ensurePostgres(source, plan, report);
    else await initializePostgres(source,plan,report);
  } finally { await source.destroy(); }
}
