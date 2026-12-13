import type { DataSource, QueryRunner } from 'typeorm';

const conflict = `ON CONFLICT (kind,id) DO UPDATE SET revision=graph.work.revision+1, pending=true,
  available_at=clock_timestamp(), queued_at=CASE WHEN graph.work.pending THEN graph.work.queued_at ELSE clock_timestamp() END`;
export const enqueue = 'INSERT INTO graph.work(kind,id) VALUES ($1,$2) ' + conflict;

export async function enqueueIds(db: DataSource | QueryRunner, kind: string, ids: string[]) {
  if (ids.length) await db.query(`INSERT INTO graph.work(kind,id) SELECT $1,unnest($2::uuid[]) ${conflict}`, [kind, ids]);
}
