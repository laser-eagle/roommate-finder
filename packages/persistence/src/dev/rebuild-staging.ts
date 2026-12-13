import { DataSource } from 'typeorm';
import { applySchemaPlans } from '../schema/cli.js';
import type { SchemaPlan } from '../schema/types.js';

const maintenanceDatabase = 'postgres';
const reservedDatabases = new Set([maintenanceDatabase, 'template0', 'template1']);

export async function rebuildStagingPostgres(plans: readonly SchemaPlan[], connectionString?: string): Promise<void> {
  const target = URL.parse(connectionString ?? '');
  const database = target?.pathname.slice(1) ?? '';
  if (!target || !['postgres:', 'postgresql:'].includes(target.protocol) || !target.hostname ||
      !/^[A-Za-z0-9_-]{1,63}$/.test(database) || reservedDatabases.has(database) || target.hash) {
    throw new Error('Set POSTGRES_URL in .env.test to a PostgreSQL URL that names the staging database.');
  }
  if (!plans.length || plans.some(plan => plan.store !== 'postgresql')) {
    throw new Error('Staging rebuild requires PostgreSQL schema plans.');
  }

  const maintenanceUrl = new URL(target);
  maintenanceUrl.pathname = `/${maintenanceDatabase}`;
  const source = new DataSource({
    type: 'postgres', url: maintenanceUrl.href, installExtensions: false,
    extra: { max: 1, connectionTimeoutMillis: 5000, query_timeout: 65000 },
  });
  await source.initialize();
  const runner = source.createQueryRunner();
  try {
    const [details]: {
      database_name: string; target_identifier: string; can_create: boolean; is_template: boolean;
    }[] = await runner.query(`SELECT current_database() AS database_name, format('%I', $1::text) AS target_identifier,
      role.rolsuper OR role.rolcreatedb AS can_create, COALESCE(target.datistemplate, false) AS is_template
      FROM pg_roles role LEFT JOIN pg_database target ON target.datname = $1
      WHERE role.rolname = current_user`, [database]);
    if (details.database_name !== maintenanceDatabase || details.is_template || !details.can_create) {
      throw new Error('Staging rebuild requires a non-template database and an administrator with CREATE DATABASE permission.');
    }

    const [{ locked }]: { locked: boolean }[] = await runner.query(
      "SELECT pg_try_advisory_lock(hashtext('roommate-staging-rebuild'), hashtext($1)) AS locked", [database],
    );
    if (!locked) throw new Error('A rebuild is already in progress for this staging database.');

    const roleNames = plans.map(plan => `roommate_${plan.config.namespace}_runtime`);
    const roles: { rolname: string }[] = await runner.query(
      'SELECT rolname FROM pg_roles WHERE rolname = ANY($1::text[])', [roleNames],
    );
    const existingRoles = new Set(roles.map(role => role.rolname));
    const runtimePlans = plans.filter(plan => existingRoles.has(`roommate_${plan.config.namespace}_runtime`));

    console.log(`Replacing PostgreSQL database ${database} on ${target.host}.`);
    await runner.query("SET statement_timeout = '60s'");
    await runner.query(`DROP DATABASE IF EXISTS ${details.target_identifier} WITH (FORCE)`);
    await runner.query(`CREATE DATABASE ${details.target_identifier} TEMPLATE template0`);

    const env = { POSTGRES_URL: target.href };
    await applySchemaPlans(plans, 'init', env);
    await applySchemaPlans(runtimePlans, 'grant-runtime', env);
  } finally {
    try { await runner.release(); } finally { await source.destroy(); }
  }
}
