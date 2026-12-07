import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { Delivery } from '../models/delivery.js';

@Injectable()
export class DeliveryRepository extends DocumentRepository<Delivery> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'delivery'); }
}
