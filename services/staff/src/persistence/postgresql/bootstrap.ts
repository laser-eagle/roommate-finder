import type { QueryRunner } from 'typeorm';

/** Current constraints and seed data beyond EntitySchema metadata. */
export default async function bootstrap(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("CREATE UNIQUE INDEX staff_assignment_scope ON staff.staff_assignment (membership_id, team_role_id, scope_type, property_id_ref) NULLS NOT DISTINCT");
}
