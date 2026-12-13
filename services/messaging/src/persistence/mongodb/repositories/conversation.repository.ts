import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { Conversation } from '../models/conversation.js';

@Injectable()
export class ConversationRepository extends DocumentRepository<Conversation> {
  constructor(@Inject(getMongoStoreToken('messaging')) store:MongoStore) { super(store, 'conversation'); }
}
