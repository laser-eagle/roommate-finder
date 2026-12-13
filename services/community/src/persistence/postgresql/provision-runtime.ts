import type { QueryRunner } from 'typeorm';
// PostgreSQL role administration uses the TypeORM QueryRunner.
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`-- Optional administrative provisioning after database initialization. No login or password is created.
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_community_runtime') THEN
        CREATE ROLE roommate_community_runtime NOLOGIN;
    END IF;
END $$;
GRANT USAGE ON SCHEMA community TO roommate_community_runtime;
REVOKE CREATE ON SCHEMA community FROM roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.connection TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.connection_event TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.property_follow TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.community_group TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.group_member TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.shared_search TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.shared_search_member TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.shortlist_item TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.shortlist_comment TO roommate_community_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON community.shortlist_vote TO roommate_community_runtime;
`);
}
