import type { QueryRunner } from 'typeorm';
// PostgreSQL role administration uses the TypeORM QueryRunner.
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`-- Optional administrative provisioning after database initialization. No login or password is created.
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_households_runtime') THEN
        CREATE ROLE roommate_households_runtime NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA households TO roommate_households_runtime;
REVOKE CREATE ON SCHEMA households FROM roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.household TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.household_member TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.household_rule TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.household_task TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.task_assignee TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.move_checklist TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.checklist_item TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.condition_record TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.condition_attachment TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.shared_expense TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.expense_share TO roommate_households_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON households.reimbursement TO roommate_households_runtime;
`);
}
