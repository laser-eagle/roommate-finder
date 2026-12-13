import { MongoStore } from '@roommate/persistence';
import { SavedSearchRepository } from './mongodb/repositories/saved_search.repository.js';
import { SearchRunRepository } from './mongodb/repositories/search_run.repository.js';
import { SearchAttemptRepository } from './mongodb/repositories/search_attempt.repository.js';
import { MatchResultRepository } from './mongodb/repositories/match_result.repository.js';
import { CanonicalHousingTargetRepository } from './mongodb/repositories/canonical_housing_target.repository.js';
import { ListingSearchProjectionRepository } from './mongodb/repositories/listing_search_projection.repository.js';
import { SearchChangeSignalRepository } from './mongodb/repositories/search_change_signal.repository.js';
import { SearchDestinationRepository } from './mongodb/repositories/search_destination.repository.js';
import { CommuteEstimateRepository } from './mongodb/repositories/commute_estimate.repository.js';

export function createSearchMongo(store:MongoStore) {
  return {
    saved_search:new SavedSearchRepository(store),
    search_run:new SearchRunRepository(store),
    search_attempt:new SearchAttemptRepository(store),
    match_result:new MatchResultRepository(store),
    canonical_housing_target:new CanonicalHousingTargetRepository(store),
    listing_search_projection:new ListingSearchProjectionRepository(store),
    search_change_signal:new SearchChangeSignalRepository(store),
    search_destination:new SearchDestinationRepository(store),
    commute_estimate:new CommuteEstimateRepository(store),
  };
}
