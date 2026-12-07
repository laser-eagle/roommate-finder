import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { MessageReceipt } from '../models/message_receipt.js';

@Injectable()
export class MessageReceiptRepository extends DocumentRepository<MessageReceipt> {
  constructor(@Inject(getMongoStoreToken('messaging')) store:MongoStore) { super(store, 'message_receipt'); }
}
