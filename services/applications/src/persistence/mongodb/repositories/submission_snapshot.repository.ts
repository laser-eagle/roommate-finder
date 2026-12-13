import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { SubmissionSnapshot } from '../models/submission_snapshot.js';

@Injectable()
export class SubmissionSnapshotRepository extends DocumentRepository<SubmissionSnapshot> {
  constructor(@Inject(getMongoStoreToken('applications')) store:MongoStore) { super(store, 'submission_snapshot'); }
}
