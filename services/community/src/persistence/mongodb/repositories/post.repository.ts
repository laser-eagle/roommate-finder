import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { Post } from '../models/post.js';

@Injectable()
export class PostRepository extends DocumentRepository<Post> {
  constructor(@Inject(getMongoStoreToken('community')) store:MongoStore) { super(store, 'post'); }
}
