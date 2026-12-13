import type { QueryRunner } from 'typeorm';
// PostgreSQL role administration uses the TypeORM QueryRunner.
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`-- Optional administrative provisioning after database initialization. No login or password is created.
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_auth_runtime') THEN
        CREATE ROLE roommate_auth_runtime NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA auth TO roommate_auth_runtime;
REVOKE CREATE ON SCHEMA auth FROM roommate_auth_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA auth TO roommate_auth_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.auth_principal TO roommate_auth_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.password_credential TO roommate_auth_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.oauth_identity TO roommate_auth_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.account_session TO roommate_auth_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.recovery_request TO roommate_auth_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.security_event TO roommate_auth_runtime;
`);
}
