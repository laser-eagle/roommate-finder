import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { Message } from '../models/message.js';

@Injectable()
export class MessageRepository extends DocumentRepository<Message> {
  constructor(@Inject(getMongoStoreToken('messaging')) store:MongoStore) { super(store, 'message'); }
}
