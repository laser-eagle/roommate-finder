import type { QueryRunner } from 'typeorm';

export default async function grant(runner: QueryRunner) {
  await runner.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='roommate_graph_runtime')
    THEN CREATE ROLE roommate_graph_runtime NOLOGIN; END IF; END $$;
    GRANT USAGE ON SCHEMA graph TO roommate_graph_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON graph.work, graph.checkpoint TO roommate_graph_runtime`);
}
