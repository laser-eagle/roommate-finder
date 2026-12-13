import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { byKind, fields, keyOf, project } from '../persistence/mappings.js';
import { GraphRepositories } from '../persistence/database.module.js';
import { ListingsSource } from './listings-source.js';

interface Work { kind: string; id: string; revision: string }
const ready = 'pending AND available_at <= CURRENT_TIMESTAMP';

@Injectable()
export class WorkQueue {
  constructor(@InjectDataSource('graph') private readonly sql: DataSource,
    private readonly repositories: GraphRepositories, private readonly mongo: ListingsSource) {}

  async processOne(): Promise<boolean> {
    // Advisory locks serialize projection per source key. Source triggers never acquire
    // this lock and can queue a newer revision while the network write is in flight.
    return this.sql.transaction(async db => {
      const candidates: Work[] = await db.query(`SELECT kind,id FROM graph.work WHERE ${ready}
        ORDER BY available_at,kind,id LIMIT 32`);
      for (const { kind, id } of candidates) {
        const [lock] = await db.query('SELECT pg_try_advisory_xact_lock(hashtext($1),hashtext($2)) AS owned', [kind, id]);
        if (!lock.owned) continue;
        const [job]: Work[] = await db.query(`SELECT * FROM graph.work WHERE kind=$1 AND id=$2 AND ${ready}`, [kind, id]);
        if (!job) continue;
        try {
          // A failed source read must not hold up healthy keys. Roll back this job's SQL
          // changes before scheduling another attempt, even if the driver aborted its statement.
          await db.transaction(savepoint => this.apply(savepoint, job));
        } catch (error) {
          Logger.warn('Projection deferred for ' + kind + ' (' + (error instanceof Error ? error.name : 'error') + ')', 'WorkQueue');
          await db.query(`UPDATE graph.work SET available_at=clock_timestamp()+interval '2 seconds'
            WHERE kind=$1 AND id=$2 AND revision=$3`, [kind, id, job.revision]);
        }
        return true;
      }
      return false;
    });
  }

  private async apply(db: EntityManager, job: Work) {
    const mapping = byKind.get(job.kind)!;
    const args = [job.kind, job.id, job.revision];
    const key = keyOf(job.kind, job.id);
    const row = mapping.table
      ? (await db.query(`SELECT ${fields(mapping).join(',')} FROM ${mapping.table} WHERE ${mapping.id}=$1`, [job.id]))[0]
      : await this.mongo.listings.findOne({ _id: job.id }, { projection: Object.fromEntries(fields(mapping).map(field => [field, 1])) });
    const value = project(mapping, row ?? undefined);
    const resolved = await this.repositories.neo4j.apply(mapping, job.id, value);
    if (value.node) {
      // Wake claims whose target reappeared, including claims detached by a prior delete.
      await db.query(`UPDATE graph.work SET pending=true, revision=revision+1, available_at=clock_timestamp(),
        queued_at=CASE WHEN pending THEN queued_at ELSE clock_timestamp() END
        WHERE (from_key=$1 OR to_key=$1) AND (kind,id) <> ($2,$3::uuid)`, [key, job.kind, job.id]);
    }
    if (!value.present) {
      await db.query('DELETE FROM graph.work WHERE kind=$1 AND id=$2 AND revision=$3', args);
      return;
    }
    await db.query(`UPDATE graph.work SET pending=$4, missing_endpoint=$4, from_key=$5, to_key=$6,
      available_at=clock_timestamp()+interval '30 seconds' WHERE kind=$1 AND id=$2 AND revision=$3`,
      [...args, !resolved, value.link?.from ?? null, value.link?.to ?? null]);
  }

  async status() {
    const [state] = await this.sql.query(`SELECT count(*)::int AS pending,
      count(*) FILTER (WHERE missing_endpoint)::int AS waiting_for_endpoint, min(queued_at) AS oldest,
      (SELECT observed_at FROM graph.checkpoint WHERE stream='listing') AS mongo_checkpoint_at,
      (SELECT last_event_lag_ms::float8 FROM graph.checkpoint WHERE stream='listing') AS mongo_last_event_lag_ms
      FROM graph.work WHERE pending`);
    return state;
  }
}
