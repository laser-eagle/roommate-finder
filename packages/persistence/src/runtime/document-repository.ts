import type { ClientSession, Db, MongoClient } from 'mongodb';
import type { CollectionDefinition } from '../schema/types.js';
import type { DocumentRepositoryContract, Page } from './types.js';
import { createDocumentRepository } from './mongodb.js';
import { RepositoryScope } from './scope.js';

export class MongoStore {
  constructor(
    private readonly client:MongoClient,
    private readonly database:Db,
    readonly definitions:CollectionDefinition[],
    private readonly scope:RepositoryScope,
    private readonly session?:ClientSession,
  ) {}
  repository<Row extends { _id:string }>(name:string):DocumentRepositoryContract<Row> {
    const definition = this.definitions.find(definition => definition.collection === name);
    if (!definition) throw new Error('Collection is not owned by this service.');
    return createDocumentRepository(this.database.collection<{_id:string}>(name), definition, this.scope.assert, this.session) as unknown as DocumentRepositoryContract<Row>;
  }
  async transaction<Repositories, Result>(factory:(store:MongoStore) => Repositories, work:(repositories:Repositories) => Promise<Result>):Promise<Result> {
    this.scope.assert();
    if (this.session) throw new Error('Nested repository transactions are not supported.');
    return this.client.withSession(session => session.withTransaction(async () => {
      const child = this.scope.child();
      try { return await work(factory(new MongoStore(this.client, this.database, this.definitions, child, session))); }
      finally { child.close(); }
    }, { readConcern:{ level:'snapshot' }, writeConcern:{ w:'majority' }, maxCommitTimeMS:10000, timeoutMS:15000 }));
  }
}

export class DocumentRepository<Row extends { _id:string }> implements DocumentRepositoryContract<Row> {
  private readonly delegate:DocumentRepositoryContract<Row>;
  constructor(store:MongoStore, collection:string) { this.delegate = store.repository<Row>(collection); }
  findById(id:string):Promise<Row | null> { return this.delegate.findById(id); }
  findMany(filter?:Partial<Row>, options?:Page<Row>):Promise<Row[]> { return this.delegate.findMany(filter, options); }
  insert(value:Row):Promise<Row> { return this.delegate.insert(value); }
  updateById(id:string, changes:Partial<Omit<Row, '_id'>>, expected?:Partial<Omit<Row, '_id'>>):Promise<boolean> { return this.delegate.updateById(id, changes, expected); }
  deleteById(id:string, expected?:Partial<Omit<Row, '_id'>>):Promise<boolean> { return this.delegate.deleteById(id, expected); }
}
