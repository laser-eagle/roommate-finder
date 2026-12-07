import { MongoStore } from '@roommate/persistence';
import { ApplicationProfileRepository } from './mongodb/repositories/application_profile.repository.js';
import { SubmissionSnapshotRepository } from './mongodb/repositories/submission_snapshot.repository.js';


export function createApplicationsMongo(store:MongoStore) {
  return {
    application_profile:new ApplicationProfileRepository(store),
    submission_snapshot:new SubmissionSnapshotRepository(store),
  };
}
