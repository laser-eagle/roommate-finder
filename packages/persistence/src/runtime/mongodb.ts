import type { ClientSession, Collection, Db, Document, Sort } from 'mongodb';
import type { CollectionDefinition } from '../schema/types.js';
import type { FieldOptions } from './values.js';
type DocumentRecord = Document & { _id:string };
import { data, fields, page } from './values.js';

export function createDocumentRepository(collection:Collection<DocumentRecord>, definition:CollectionDefinition, assertActive:() => void, session?:ClientSession) {
  const schema = definition.schema.$jsonSchema || definition.schema.$and.find((rule:Document) => rule.$jsonSchema).$jsonSchema;
  const names = Object.keys(schema.properties);
  const options = { session, maxTimeMS:10000 };
  function record(value:Record<string, unknown>, settings?:FieldOptions) { fields(value, names, settings); data(value); return value; }
  function key(value:unknown):string {
    const rule = schema.properties._id;
    if (typeof value !== 'string' || value.length < (rule.minLength || 1) || (rule.pattern && !new RegExp(rule.pattern).test(value))) throw new Error('Invalid document primary key.');
    return value;
  }
  return Object.freeze({
    async findById(id:string) { assertActive(); return collection.findOne({ _id:key(id) }, options); },
    async findMany(filter = {}, settings = {}) {
      assertActive();
      const { limit, offset, order } = page(settings, names);
      const sort = Object.fromEntries(Object.entries({ ...order, _id:order._id || 'ASC' }).map(([key, direction]) => [key, direction === 'ASC' ? 1 : -1]));
      return collection.find(record(filter), options).sort(sort as Sort).skip(offset).limit(limit).toArray();
    },
    async insert(value:DocumentRecord) {
      assertActive(); record(value, { empty:false }); key(value._id);
      await collection.insertOne(value, { session });
      return collection.findOne({ _id:value._id }, options);
    },
    async updateById(id:string, changes:Record<string, unknown>, expected = {}) {
      assertActive(); key(id);
      record(changes, { empty:false, excluded:['_id'] });
      record(expected, { excluded:['_id'] });
      const result = await collection.updateOne({ ...expected, _id:id }, { $set:changes }, options);
      return result.matchedCount === 1;
    },
    async deleteById(id:string, expected = {}) {
      assertActive(); key(id); record(expected, { excluded:['_id'] });
      return (await collection.deleteOne({ ...expected, _id:id }, options)).deletedCount === 1;
    },
  });
}

export async function verifyMongo(database:Db, definitions:CollectionDefinition[]) {
  const collections = await database.listCollections({}, { nameOnly:true, authorizedCollections:true }).toArray();
  const present = new Set(collections.map(collection => collection.name));
  for (const definition of definitions) {
    if (!present.has(definition.collection)) throw new Error('An owned collection is missing or inaccessible. Initialize the database before startup.');
    await database.collection<DocumentRecord>(definition.collection).findOne({}, { projection:{ _id:1 }, maxTimeMS:5000 });
  }
}
