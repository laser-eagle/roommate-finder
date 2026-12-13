import type { QueryRunner } from 'typeorm';
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_organizations_runtime') THEN CREATE ROLE roommate_organizations_runtime NOLOGIN; END IF; END $$;
GRANT USAGE ON SCHEMA organizations TO roommate_organizations_runtime;
REVOKE CREATE ON SCHEMA organizations FROM roommate_organizations_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON organizations.organization TO roommate_organizations_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON organizations.organization_member TO roommate_organizations_runtime;
`);
}
