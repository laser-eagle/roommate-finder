import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { SearchRepositories } from './repositories.js';
import { SavedSearchRepository } from './mongodb/repositories/saved_search.repository.js';
import { SearchRunRepository } from './mongodb/repositories/search_run.repository.js';
import { SearchAttemptRepository } from './mongodb/repositories/search_attempt.repository.js';
import { MatchResultRepository } from './mongodb/repositories/match_result.repository.js';
import { CanonicalHousingTargetRepository } from './mongodb/repositories/canonical_housing_target.repository.js';
import { ListingSearchProjectionRepository } from './mongodb/repositories/listing_search_projection.repository.js';
import { SearchChangeSignalRepository } from './mongodb/repositories/search_change_signal.repository.js';
import { SearchDestinationRepository } from './mongodb/repositories/search_destination.repository.js';
import { CommuteEstimateRepository } from './mongodb/repositories/commute_estimate.repository.js';
export { SearchRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'search', directory:new URL('./', import.meta.url), stores:['mongodb', 'neo4j'] }, env),
      ],
      providers:[SavedSearchRepository, SearchRunRepository, SearchAttemptRepository, MatchResultRepository, CanonicalHousingTargetRepository, ListingSearchProjectionRepository, SearchChangeSignalRepository, SearchDestinationRepository, CommuteEstimateRepository, SearchRepositories],
      exports:[SavedSearchRepository, SearchRunRepository, SearchAttemptRepository, MatchResultRepository, CanonicalHousingTargetRepository, ListingSearchProjectionRepository, SearchChangeSignalRepository, SearchDestinationRepository, CommuteEstimateRepository, SearchRepositories],
    };
  }
}
