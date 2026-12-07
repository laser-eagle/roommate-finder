import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { DeliverySecret } from '../models/delivery_secret.js';

@Injectable()
export class DeliverySecretRepository extends DocumentRepository<DeliverySecret> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'delivery_secret'); }
}
