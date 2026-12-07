import type { QueryRunner } from 'typeorm';
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_staff_runtime') THEN CREATE ROLE roommate_staff_runtime NOLOGIN; END IF; END $$;
GRANT USAGE ON SCHEMA staff TO roommate_staff_runtime;
REVOKE CREATE ON SCHEMA staff FROM roommate_staff_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON staff.staff_assignment TO roommate_staff_runtime;
`);
}
