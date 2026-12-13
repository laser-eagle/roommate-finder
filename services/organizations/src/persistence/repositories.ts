import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { BusinessProfileRepository } from './mongodb/repositories/business_profile.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { createOrganizationsMongo } from './repository-factories.js';


export interface OrganizationsMongo {
  readonly business_profile:BusinessProfileRepository;
}

@Injectable()
export class OrganizationsRepositories {
  readonly service = 'organizations' as const;
  readonly mongodb:Transactional<OrganizationsMongo>;
  constructor(
    @Inject(getConnectionsToken('organizations')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('organizations')) store:MongoStore,
    mongo_business_profile:BusinessProfileRepository,
  ) {
    this.mongodb = Object.freeze({
      business_profile:mongo_business_profile,
      transaction:<Result>(work:(repositories:OrganizationsMongo) => Promise<Result>) => store.transaction(createOrganizationsMongo, work),
    });
  }
  close():Promise<void> { return this.connections.close(); }
}
