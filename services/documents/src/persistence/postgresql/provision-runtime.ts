import type { QueryRunner } from 'typeorm';
// PostgreSQL role administration uses the TypeORM QueryRunner.
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`-- Optional administrative provisioning after database initialization. No login or password is created.
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_documents_runtime') THEN
        CREATE ROLE roommate_documents_runtime NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA documents TO roommate_documents_runtime;
REVOKE CREATE ON SCHEMA documents FROM roommate_documents_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON documents.resource_binding TO roommate_documents_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON documents.document_grant TO roommate_documents_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON documents.file_access_event TO roommate_documents_runtime;
`);
}
