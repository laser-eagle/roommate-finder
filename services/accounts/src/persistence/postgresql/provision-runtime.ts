import type { QueryRunner } from 'typeorm';
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_accounts_runtime') THEN CREATE ROLE roommate_accounts_runtime NOLOGIN; END IF; END $$;
GRANT USAGE ON SCHEMA accounts TO roommate_accounts_runtime;
REVOKE CREATE ON SCHEMA accounts FROM roommate_accounts_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA accounts TO roommate_accounts_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts.account TO roommate_accounts_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts.role TO roommate_accounts_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts.account_role TO roommate_accounts_runtime;
GRANT SELECT, INSERT, UPDATE ON accounts.account_email TO roommate_accounts_runtime;
REVOKE DELETE ON accounts.account_email FROM roommate_accounts_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts.registration_request TO roommate_accounts_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts.requested_role TO roommate_accounts_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts.activation_challenge TO roommate_accounts_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts.provisioning_step TO roommate_accounts_runtime;
`);
}
