import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { ApplicationProfileRepository } from './mongodb/repositories/application_profile.repository.js';
import { SubmissionSnapshotRepository } from './mongodb/repositories/submission_snapshot.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { createApplicationsMongo } from './repository-factories.js';


export interface ApplicationsMongo {
  readonly application_profile:ApplicationProfileRepository;
  readonly submission_snapshot:SubmissionSnapshotRepository;
}

@Injectable()
export class ApplicationsRepositories {
  readonly service = 'applications' as const;
  readonly mongodb:Transactional<ApplicationsMongo>;
  constructor(
    @Inject(getConnectionsToken('applications')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('applications')) store:MongoStore,
    mongo_application_profile:ApplicationProfileRepository,
    mongo_submission_snapshot:SubmissionSnapshotRepository,
  ) {
    this.mongodb = Object.freeze({
      application_profile:mongo_application_profile,
      submission_snapshot:mongo_submission_snapshot,
      transaction:<Result>(work:(repositories:ApplicationsMongo) => Promise<Result>) => store.transaction(createApplicationsMongo, work),
    });
  }
  close():Promise<void> { return this.connections.close(); }
}
