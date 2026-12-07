import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { BSON, MongoServerError, type ChangeStreamOptions } from 'mongodb';
import { DataSource, type QueryRunner } from 'typeorm';
import { ListingsSource } from './listings-source.js';
import { enqueue, enqueueIds } from '../persistence/queue-sql.js';
import { byKind, fields } from '../persistence/mappings.js';

const streamName = 'listing';
const checkpoint = `INSERT INTO graph.checkpoint(stream,token,last_event_lag_ms) VALUES ('listing',$1,$2)
  ON CONFLICT(stream) DO UPDATE SET token=excluded.token,observed_at=clock_timestamp(),
  last_event_lag_ms=coalesce(excluded.last_event_lag_ms, graph.checkpoint.last_event_lag_ms)`;
const listing = byKind.get('Listing');
const watchedFields = listing ? fields(listing).filter(field => field !== '_id') : [];
const events = [{ $match: { $or: [
  { operationType: { $in: ['insert','replace','delete','drop','rename','invalidate'] } },
  ...watchedFields.map(field => ({ ['updateDescription.updatedFields.' + field]: { $exists: true } })),
  { 'updateDescription.removedFields': { $in: watchedFields } },
] } }];
const expired = (err: unknown) => err instanceof MongoServerError &&
  ([260, 280, 286].includes(Number(err.code)) || err.codeName === 'ChangeStreamHistoryLost');

@Injectable()
export class ListingsCapture {
  constructor(@InjectDataSource('graph') private readonly sql: DataSource, private readonly source: ListingsSource) {}

  private async snapshot(db: QueryRunner, signal: AbortSignal) {
    // Watch starts at this server timestamp. Changes during enumeration will replay.
    const hello = await this.source.client.db('admin').command({ hello: 1 });
    if (!(hello.operationTime instanceof BSON.Timestamp)) throw Error('Missing MongoDB operation time');
    await db.query(`UPDATE graph.work SET pending=true,revision=revision+1,available_at=clock_timestamp() WHERE kind='Listing'`);
    const cursor = this.source.listings.find({}, { projection: { _id: 1 }, batchSize: 256 });
    try {
      let ids: string[] = [];
      const flush = async () => {
        await enqueueIds(db, 'Listing', ids);
        ids = [];
      };
      for await (const listing of cursor) {
        signal.throwIfAborted();
        ids.push(listing._id);
        if (ids.length === 256) await flush();
      }
      await flush();
    } finally { await cursor.close(); }
    return { startAtOperationTime: hello.operationTime };
  }

  async listen(signal: AbortSignal) {
    const db = this.sql.createQueryRunner();
    await db.connect();
    let leader = false;
    try {
      const [lock] = await db.query("SELECT pg_try_advisory_lock(872341,1) AS owned");
      if (!lock.owned) return;
      leader = true;
      const [saved] = await db.query('SELECT token FROM graph.checkpoint WHERE stream=$1', [streamName]);
      const options: ChangeStreamOptions = saved?.token
        ? { resumeAfter: BSON.EJSON.parse(saved.token) } : await this.snapshot(db, signal);
      const cursor = this.source.listings.watch(events, { ...options, maxAwaitTimeMS: 1000 });
      let lastToken = saved?.token;
      let lastHeartbeat = 0;
      try {
        while (!signal.aborted) {
          const event = await cursor.tryNext();
          if (event && ['drop','rename','invalidate'].includes(event.operationType)) {
            await db.query('DELETE FROM graph.checkpoint WHERE stream=$1', [streamName]);
            return;
          }
          const token = cursor.resumeToken && BSON.EJSON.stringify(cursor.resumeToken);
          if (!token || (!event && token === lastToken && Date.now() - lastHeartbeat < 5000)) continue;
          await db.startTransaction();
          try {
            if (event && 'documentKey' in event) await db.query(enqueue, ['Listing', event.documentKey._id]);
            const lag = event && 'wallTime' in event && event.wallTime instanceof Date
              ? Math.max(0, Date.now() - event.wallTime.getTime()) : null;
            await db.query(checkpoint, [token, lag]);
            await db.commitTransaction();
          } catch (error) { await db.rollbackTransaction(); throw error; }
          lastToken = token;
          lastHeartbeat = Date.now();
        }
      } catch (error) {
        if (!expired(error)) throw error;
        await db.query('DELETE FROM graph.checkpoint WHERE stream=$1', [streamName]);
      } finally { await cursor.close(); }
    } finally {
      try { if (leader) await db.query('SELECT pg_advisory_unlock(872341,1)'); }
      finally { await db.release(); }
    }
  }
}
