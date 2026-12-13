import { MongoStore } from '@roommate/persistence';
import { BusinessProfileRepository } from './mongodb/repositories/business_profile.repository.js';


export function createOrganizationsMongo(store:MongoStore) {
  return {
    business_profile:new BusinessProfileRepository(store),
  };
}
