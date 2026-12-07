import type { QueryRunner } from 'typeorm';
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_privacy_runtime') THEN CREATE ROLE roommate_privacy_runtime NOLOGIN; END IF; END $$;
GRANT USAGE ON SCHEMA privacy TO roommate_privacy_runtime;
REVOKE CREATE ON SCHEMA privacy FROM roommate_privacy_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON privacy.privacy_setting TO roommate_privacy_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON privacy.account_block TO roommate_privacy_runtime;
`);
}
