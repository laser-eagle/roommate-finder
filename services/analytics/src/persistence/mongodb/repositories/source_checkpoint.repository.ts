import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { SourceCheckpoint } from '../models/source_checkpoint.js';

@Injectable()
export class SourceCheckpointRepository extends DocumentRepository<SourceCheckpoint> {
  constructor(@Inject(getMongoStoreToken('analytics')) store:MongoStore) { super(store, 'source_checkpoint'); }
}
