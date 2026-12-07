import type { QueryRunner } from 'typeorm';

/** Current constraints and seed data beyond EntitySchema metadata. */
export default async function bootstrap(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("CREATE UNIQUE INDEX waitlist_one_active_target ON listings.waitlist_entry USING btree (applicant_account_id_ref, property_id, unit_id, room_id) NULLS NOT DISTINCT WHERE (status = 'active'::text)");
}
