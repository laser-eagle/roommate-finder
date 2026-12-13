import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import { pathToFileURL } from 'node:url';
import type { DataSource } from 'typeorm';
import { DatabaseModule, GraphRepositories } from './persistence/database.module.js';
import { edgeTypes, mappings } from './persistence/mappings.js';
import { enqueueIds } from './persistence/queue-sql.js';
import { ListingsSource } from './worker/listings-source.js';

@Module({ imports: [DatabaseModule.register()], providers: [ListingsSource] })
class ReconcileModule {}

// Queue both sides. A graph restored from an old backup can contain keys that no longer exist in the queue.
export async function reconcile() {
  const app = await NestFactory.createApplicationContext(ReconcileModule, { abortOnError: false });
  try {
    const sql = app.get<DataSource>(getDataSourceToken('graph'));
    const graph = app.get(GraphRepositories).neo4j;
    await graph.retirePreviousMappings();
    const listings = app.get(ListingsSource).listings;
    await sql.query('UPDATE graph.work SET pending=true,revision=revision+1,available_at=clock_timestamp()');
    for (const m of mappings) {
      let after: string | null = null;
      for (;;) {
        const ids: string[] = m.table
          ? (await sql.query(`SELECT ${m.id} AS id FROM ${m.table}
              WHERE ($1::uuid IS NULL OR ${m.id}>$1) ORDER BY ${m.id} LIMIT 256`, [after])).map((r: {id:string}) => r.id)
          : (await listings.find(after ? { _id: { $gt: after } } : {}, { projection: { _id: 1 } }).sort({_id:1}).limit(256).toArray()).map(r => r._id);
        if (!ids.length) break;
        await enqueueIds(sql, m.kind, ids);
        after = ids.at(-1)!;
      }
      // Both directions use the source record key.
      for (const type of [...(!m.edgeOnly ? ['node'] : []), ...edgeTypes(m)]) {
        let cursor = '';
        for (;;) {
          const keys = await graph.inventory(type, m.kind, cursor);
          if (!keys.length) break;
          await enqueueIds(sql, m.kind, keys.map(key => key.slice(m.kind.length + 1)));
          cursor = keys.at(-1)!;
        }
      }
    }
  } finally { await app.close(); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await reconcile();
