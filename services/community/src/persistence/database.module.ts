import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { CommunityRepositories } from './repositories.js';
import { PostRepository } from './mongodb/repositories/post.repository.js';
import { PostCommentRepository } from './mongodb/repositories/post_comment.repository.js';
import { PostReactionRepository } from './mongodb/repositories/post_reaction.repository.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import entities from './postgresql/entities/index.js';
import { createDataSourceOptions } from './postgresql/data-source.js';
export { CommunityRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'community', directory:new URL('./', import.meta.url), stores:['postgresql', 'mongodb', 'neo4j'], postgresOptions:createDataSourceOptions }, env),
        TypeOrmModule.forFeature(entities, 'community'),
      ],
      providers:[PostRepository, PostCommentRepository, PostReactionRepository, CommunityRepositories],
      exports:[TypeOrmModule, PostRepository, PostCommentRepository, PostReactionRepository, CommunityRepositories],
    };
  }
}
