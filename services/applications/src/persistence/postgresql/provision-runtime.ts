import type { QueryRunner } from 'typeorm';
// PostgreSQL role administration uses the TypeORM QueryRunner.
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`-- Optional administrative provisioning after database initialization. No login or password is created.
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_applications_runtime') THEN
        CREATE ROLE roommate_applications_runtime NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA applications TO roommate_applications_runtime;
REVOKE CREATE ON SCHEMA applications FROM roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.rental_application TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.application_applicant TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.application_document TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.application_status_event TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.application_review TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.information_request TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.prospect TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.inquiry TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.prospect_stage_event TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.follow_up_task TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.prospect_note TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.tour_slot TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.tour_appointment TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.tour_attendee TO roommate_applications_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON applications.calendar_invitation TO roommate_applications_runtime;
`);
}
