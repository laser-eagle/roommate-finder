import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { PostReaction } from '../models/post_reaction.js';

@Injectable()
export class PostReactionRepository extends DocumentRepository<PostReaction> {
  constructor(@Inject(getMongoStoreToken('community')) store:MongoStore) { super(store, 'post_reaction'); }
}
