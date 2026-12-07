import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { PostComment } from '../models/post_comment.js';

@Injectable()
export class PostCommentRepository extends DocumentRepository<PostComment> {
  constructor(@Inject(getMongoStoreToken('community')) store:MongoStore) { super(store, 'post_comment'); }
}
