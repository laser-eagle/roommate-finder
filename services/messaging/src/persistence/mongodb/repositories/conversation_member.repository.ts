import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { ConversationMember } from '../models/conversation_member.js';

@Injectable()
export class ConversationMemberRepository extends DocumentRepository<ConversationMember> {
  constructor(@Inject(getMongoStoreToken('messaging')) store:MongoStore) { super(store, 'conversation_member'); }
}
