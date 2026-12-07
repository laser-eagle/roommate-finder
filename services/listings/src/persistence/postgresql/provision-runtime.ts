import type { QueryRunner } from 'typeorm';
// PostgreSQL role administration uses the TypeORM QueryRunner.
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`-- Optional administrative provisioning after database initialization. No login or password is created.
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_listings_runtime') THEN
        CREATE ROLE roommate_listings_runtime NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA listings TO roommate_listings_runtime;
REVOKE CREATE ON SCHEMA listings FROM roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.property_portfolio TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.property TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.building TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.housing_unit TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.room TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.occupancy_record TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.waitlist_entry TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.saved_listing TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.listing_operation TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.listing_operation_item TO roommate_listings_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON listings.listing_import TO roommate_listings_runtime;
`);
}
