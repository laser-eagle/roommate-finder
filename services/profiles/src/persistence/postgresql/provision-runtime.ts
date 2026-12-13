import type { QueryRunner } from 'typeorm';
export default async function provisionRuntime(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'roommate_profiles_runtime') THEN CREATE ROLE roommate_profiles_runtime NOLOGIN; END IF; END $$;
GRANT USAGE ON SCHEMA profiles TO roommate_profiles_runtime;
REVOKE CREATE ON SCHEMA profiles FROM roommate_profiles_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA profiles TO roommate_profiles_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles.profile_reference TO roommate_profiles_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles.saved_profile TO roommate_profiles_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles.personal_profile TO roommate_profiles_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles.housing_preference TO roommate_profiles_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles.compatibility_profile TO roommate_profiles_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles.profile_education TO roommate_profiles_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles.profile_employment TO roommate_profiles_runtime;
GRANT SELECT ON profiles.compatibility_questionnaire TO roommate_profiles_runtime;
GRANT SELECT ON profiles.compatibility_question TO roommate_profiles_runtime;
GRANT SELECT ON profiles.compatibility_option TO roommate_profiles_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles.compatibility_answer TO roommate_profiles_runtime;
`);
}
