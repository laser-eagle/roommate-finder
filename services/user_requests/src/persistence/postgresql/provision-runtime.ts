import type { QueryRunner } from 'typeorm';
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_user_requests_runtime') THEN CREATE ROLE roommate_user_requests_runtime NOLOGIN; END IF; END $$;
GRANT USAGE ON SCHEMA user_requests TO roommate_user_requests_runtime;
REVOKE CREATE ON SCHEMA user_requests FROM roommate_user_requests_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_requests.data_deletion_request TO roommate_user_requests_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_requests.deletion_step TO roommate_user_requests_runtime;
`);
}
