import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { MessagingRepositories } from './repositories.js';
import { ConversationRepository } from './mongodb/repositories/conversation.repository.js';
import { ConversationMemberRepository } from './mongodb/repositories/conversation_member.repository.js';
import { MessageRepository } from './mongodb/repositories/message.repository.js';
import { MessageReceiptRepository } from './mongodb/repositories/message_receipt.repository.js';
export { MessagingRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'messaging', directory:new URL('./', import.meta.url), stores:['mongodb'] }, env),
      ],
      providers:[ConversationRepository, ConversationMemberRepository, MessageRepository, MessageReceiptRepository, MessagingRepositories],
      exports:[ConversationRepository, ConversationMemberRepository, MessageRepository, MessageReceiptRepository, MessagingRepositories],
    };
  }
}
