import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { DeliveryAttempt } from '../models/delivery_attempt.js';

@Injectable()
export class DeliveryAttemptRepository extends DocumentRepository<DeliveryAttempt> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'delivery_attempt'); }
}
