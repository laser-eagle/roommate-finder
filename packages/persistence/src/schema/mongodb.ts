import type { Db } from 'mongodb';
import type { Environment, SchemaPlan, Report } from './types.js';
import { MongoClient, MongoServerError } from 'mongodb';
import { isDeepStrictEqual } from 'node:util';

/** Initializes collections with current validators and indexes. */
export async function initializeMongo(database:Db, plan:SchemaPlan, report:Report = () => {}, allowExisting = false) {
  if (database.databaseName !== plan.config.database) throw new Error('MongoDB owner mismatch.');
  if (!allowExisting && await database.listCollections().hasNext()) throw new Error('Database already contains collections. Use a fresh prototype database.');
  for (const collection of plan.collections) {
    const filter = { name: collection.collection };
    let existing = allowExisting ? await database.listCollections(filter, { nameOnly: false }).next() : null;
    if (!existing) {
      try {
        await database.createCollection(collection.collection, {
          validator: collection.schema, validationLevel: 'strict', validationAction: 'error', maxTimeMS: 30000,
        });
      } catch (error) {
        if (!allowExisting || !(error instanceof MongoServerError) || error.codeName !== 'NamespaceExists') throw error;
        existing = await database.listCollections(filter, { nameOnly: false }).next();
        if (!existing) throw error;
      }
    }

    if (existing && (existing.type !== 'collection' ||
        !isDeepStrictEqual(existing.options?.validator, collection.schema) ||
        (existing.options?.validationLevel ?? 'strict') !== 'strict' ||
        (existing.options?.validationAction ?? 'error') !== 'error')) {
      throw new Error(`MongoDB collection ${database.databaseName}.${collection.collection} differs from its current validator definition.`);
    }
    if (collection.indexes.length) await database.collection(collection.collection).createIndexes(collection.indexes, { maxTimeMS: 30000 });
    if (!existing) report(collection.collection);
  }
}
export async function mongo(plan:SchemaPlan, env:Environment, report:Report, allowExisting = false) {
  if (!env.MONGODB_URL) throw new Error('MONGODB_URL is required.');
  const client = new MongoClient(env.MONGODB_URL, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000, socketTimeoutMS: 35000 });
  try {
    await client.connect();
    await initializeMongo(client.db(plan.config.database), plan, report, allowExisting);
  } finally { await client.close(); }
}
