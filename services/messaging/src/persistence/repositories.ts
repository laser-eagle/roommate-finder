import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { ConversationRepository } from './mongodb/repositories/conversation.repository.js';
import { ConversationMemberRepository } from './mongodb/repositories/conversation_member.repository.js';
import { MessageRepository } from './mongodb/repositories/message.repository.js';
import { MessageReceiptRepository } from './mongodb/repositories/message_receipt.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { createMessagingMongo } from './repository-factories.js';

export interface MessagingMongo {
  readonly conversation:ConversationRepository;
  readonly conversation_member:ConversationMemberRepository;
  readonly message:MessageRepository;
  readonly message_receipt:MessageReceiptRepository;
}

@Injectable()
export class MessagingRepositories {
  readonly service = 'messaging' as const;
  readonly mongodb:Transactional<MessagingMongo>;
  constructor(
    @Inject(getConnectionsToken('messaging')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('messaging')) store:MongoStore,
    mongo_conversation:ConversationRepository,
    mongo_conversation_member:ConversationMemberRepository,
    mongo_message:MessageRepository,
    mongo_message_receipt:MessageReceiptRepository,
  ) {
    this.mongodb = Object.freeze({
      conversation:mongo_conversation,
      conversation_member:mongo_conversation_member,
      message:mongo_message,
      message_receipt:mongo_message_receipt,
      transaction:<Result>(work:(repositories:MessagingMongo) => Promise<Result>) => store.transaction(createMessagingMongo, work),
    });
  }
  close():Promise<void> { return this.connections.close(); }
}
