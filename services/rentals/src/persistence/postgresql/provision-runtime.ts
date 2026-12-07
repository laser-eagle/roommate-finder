import type { QueryRunner } from 'typeorm';
// PostgreSQL role administration uses the TypeORM QueryRunner.
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`-- Optional administrative provisioning after database initialization. No login or password is created.
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_rentals_runtime') THEN
        CREATE ROLE roommate_rentals_runtime NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA rentals TO roommate_rentals_runtime;
REVOKE CREATE ON SCHEMA rentals FROM roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.lease_agreement TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.lease_party TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.lease_document TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.signature_request TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.renewal_offer TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.renewal_response TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.charge TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.payment_record TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.payment_allocation TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.payment_adjustment TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.payment_transaction TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.receipt TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.maintenance_request TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.maintenance_update TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.maintenance_attachment TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.announcement TO roommate_rentals_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON rentals.announcement_recipient TO roommate_rentals_runtime;
`);
}
