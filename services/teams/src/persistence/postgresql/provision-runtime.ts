import type { QueryRunner } from 'typeorm';
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_teams_runtime') THEN CREATE ROLE roommate_teams_runtime NOLOGIN; END IF; END $$;
GRANT USAGE ON SCHEMA teams TO roommate_teams_runtime;
REVOKE CREATE ON SCHEMA teams FROM roommate_teams_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON teams.team_role TO roommate_teams_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON teams.permission TO roommate_teams_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON teams.team_role_permission TO roommate_teams_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON teams.team, teams.team_member TO roommate_teams_runtime;
`);
}
