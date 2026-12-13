import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { PostRepository } from './mongodb/repositories/post.repository.js';
import { PostCommentRepository } from './mongodb/repositories/post_comment.repository.js';
import { PostReactionRepository } from './mongodb/repositories/post_reaction.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { getGraphStoreToken, type GraphNodeRepository, type GraphRelationshipRepository } from '@roommate/persistence';
import type * as Graph from './neo4j/models/index.js';
import { createCommunityMongo } from './repository-factories.js';


export interface CommunityMongo {
  readonly post:PostRepository;
  readonly post_comment:PostCommentRepository;
  readonly post_reaction:PostReactionRepository;
}

export interface CommunityGraph {
  readonly nodes: {
    readonly CommunityAccount: GraphNodeRepository<Graph.AccountNode>;
    readonly CommunityGroup: GraphNodeRepository<Graph.GroupNode>;
    readonly CommunityProperty: GraphNodeRepository<Graph.PropertyNode>;
    readonly CommunitySharedSearch: GraphNodeRepository<Graph.SharedSearchNode>;
  };
  readonly relationships: {
    readonly COMMUNITY_CONNECTED_TO: GraphRelationshipRepository<Graph.ConnectedToRelationship, 'source_key'>;
    readonly COMMUNITY_FOLLOWS_PROPERTY: GraphRelationshipRepository<Graph.FollowsPropertyRelationship, 'source_key'>;
    readonly COMMUNITY_MEMBER_OF: GraphRelationshipRepository<Graph.MemberOfRelationship, 'source_key'>;
    readonly COMMUNITY_PARTICIPATES_IN: GraphRelationshipRepository<Graph.ParticipatesInRelationship, 'source_key'>;
  };
}

@Injectable()
export class CommunityRepositories {
  readonly service = 'community' as const;
  readonly mongodb:Transactional<CommunityMongo>;
  readonly neo4j:Transactional<CommunityGraph>;
  constructor(
    @Inject(getConnectionsToken('community')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('community')) store:MongoStore,
    mongo_post:PostRepository,
    mongo_post_comment:PostCommentRepository,
    mongo_post_reaction:PostReactionRepository,
    @Inject(getGraphStoreToken('community')) graph:Transactional<CommunityGraph>,
  ) {
    this.mongodb = Object.freeze({
      post:mongo_post,
      post_comment:mongo_post_comment,
      post_reaction:mongo_post_reaction,
      transaction:<Result>(work:(repositories:CommunityMongo) => Promise<Result>) => store.transaction(createCommunityMongo, work),
    });
    this.neo4j = graph;
  }
  close():Promise<void> { return this.connections.close(); }
}
