import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { SavedSearchRepository } from './mongodb/repositories/saved_search.repository.js';
import { SearchRunRepository } from './mongodb/repositories/search_run.repository.js';
import { SearchAttemptRepository } from './mongodb/repositories/search_attempt.repository.js';
import { MatchResultRepository } from './mongodb/repositories/match_result.repository.js';
import { CanonicalHousingTargetRepository } from './mongodb/repositories/canonical_housing_target.repository.js';
import { ListingSearchProjectionRepository } from './mongodb/repositories/listing_search_projection.repository.js';
import { SearchChangeSignalRepository } from './mongodb/repositories/search_change_signal.repository.js';
import { SearchDestinationRepository } from './mongodb/repositories/search_destination.repository.js';
import { CommuteEstimateRepository } from './mongodb/repositories/commute_estimate.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { getGraphStoreToken, type GraphNodeRepository, type GraphRelationshipRepository } from '@roommate/persistence';
import type * as Graph from './neo4j/models/index.js';
import { createSearchMongo } from './repository-factories.js';

export interface SearchMongo {
  readonly saved_search:SavedSearchRepository;
  readonly search_run:SearchRunRepository;
  readonly search_attempt:SearchAttemptRepository;
  readonly match_result:MatchResultRepository;
  readonly canonical_housing_target:CanonicalHousingTargetRepository;
  readonly listing_search_projection:ListingSearchProjectionRepository;
  readonly search_change_signal:SearchChangeSignalRepository;
  readonly search_destination:SearchDestinationRepository;
  readonly commute_estimate:CommuteEstimateRepository;
}

export interface SearchGraph {
  readonly nodes: {
    readonly SearchMatchProfile: GraphNodeRepository<Graph.MatchProfileNode>;
  };
  readonly relationships: {
    readonly SEARCH_COMPATIBLE_WITH: GraphRelationshipRepository<Graph.CompatibleWithRelationship, 'evaluation_id'>;
  };
}

@Injectable()
export class SearchRepositories {
  readonly service = 'search' as const;
  readonly mongodb:Transactional<SearchMongo>;
  readonly neo4j:Transactional<SearchGraph>;
  constructor(
    @Inject(getConnectionsToken('search')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('search')) store:MongoStore,
    mongo_saved_search:SavedSearchRepository,
    mongo_search_run:SearchRunRepository,
    mongo_search_attempt:SearchAttemptRepository,
    mongo_match_result:MatchResultRepository,
    mongo_canonical_housing_target:CanonicalHousingTargetRepository,
    mongo_listing_search_projection:ListingSearchProjectionRepository,
    mongo_search_change_signal:SearchChangeSignalRepository,
    mongo_search_destination:SearchDestinationRepository,
    mongo_commute_estimate:CommuteEstimateRepository,
    @Inject(getGraphStoreToken('search')) graph:Transactional<SearchGraph>,
  ) {
    this.mongodb = Object.freeze({
      saved_search:mongo_saved_search,
      search_run:mongo_search_run,
      search_attempt:mongo_search_attempt,
      match_result:mongo_match_result,
      canonical_housing_target:mongo_canonical_housing_target,
      listing_search_projection:mongo_listing_search_projection,
      search_change_signal:mongo_search_change_signal,
      search_destination:mongo_search_destination,
      commute_estimate:mongo_commute_estimate,
      transaction:<Result>(work:(repositories:SearchMongo) => Promise<Result>) => store.transaction(createSearchMongo, work),
    });
    this.neo4j = graph;
  }
  close():Promise<void> { return this.connections.close(); }
}
