import { MongoStore } from '@roommate/persistence';
import { ConversationRepository } from './mongodb/repositories/conversation.repository.js';
import { ConversationMemberRepository } from './mongodb/repositories/conversation_member.repository.js';
import { MessageRepository } from './mongodb/repositories/message.repository.js';
import { MessageReceiptRepository } from './mongodb/repositories/message_receipt.repository.js';

export function createMessagingMongo(store:MongoStore) {
  return {
    conversation:new ConversationRepository(store),
    conversation_member:new ConversationMemberRepository(store),
    message:new MessageRepository(store),
    message_receipt:new MessageReceiptRepository(store),
  };
}
