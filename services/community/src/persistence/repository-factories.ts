import { MongoStore } from '@roommate/persistence';
import { PostRepository } from './mongodb/repositories/post.repository.js';
import { PostCommentRepository } from './mongodb/repositories/post_comment.repository.js';
import { PostReactionRepository } from './mongodb/repositories/post_reaction.repository.js';


export function createCommunityMongo(store:MongoStore) {
  return {
    post:new PostRepository(store),
    post_comment:new PostCommentRepository(store),
    post_reaction:new PostReactionRepository(store),
  };
}
