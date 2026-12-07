import type { QueryRunner } from 'typeorm';
import emailGuards from './email-guards.js';

/** Current constraints and seed data beyond EntitySchema metadata. */
export default async function bootstrap(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.manager.createQueryBuilder().insert().into("accounts.role").values([
      { role_code:"renter", description:"Person seeking rental housing" },
      { role_code:"roommate_seeker", description:"Person seeking a compatible roommate" },
      { role_code:"landlord", description:"Individual housing owner" },
      { role_code:"property_manager", description:"Person managing housing for an organization" },
    ]).execute();
    await queryRunner.query(emailGuards);
}
