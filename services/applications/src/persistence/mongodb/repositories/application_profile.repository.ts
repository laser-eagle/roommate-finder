import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { ApplicationProfile } from '../models/application_profile.js';

@Injectable()
export class ApplicationProfileRepository extends DocumentRepository<ApplicationProfile> {
  constructor(@Inject(getMongoStoreToken('applications')) store:MongoStore) { super(store, 'application_profile'); }
}
