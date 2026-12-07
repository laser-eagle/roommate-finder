import type { QueryRunner } from 'typeorm';
// PostgreSQL role administration uses the TypeORM QueryRunner.
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`-- Optional administrative provisioning after database initialization. No login or password is created.
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_trust_runtime') THEN
        CREATE ROLE roommate_trust_runtime NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA trust TO roommate_trust_runtime;
REVOKE CREATE ON SCHEMA trust FROM roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.verification_case TO roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.verification_evidence TO roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.verification_review TO roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.verification_challenge TO roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.moderation_case TO roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.report TO roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.moderation_action TO roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.moderation_appeal TO roommate_trust_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON trust.enforcement_receipt TO roommate_trust_runtime;
`);
}
