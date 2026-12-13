import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { Notification } from '../models/notification.js';

@Injectable()
export class NotificationRepository extends DocumentRepository<Notification> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'notification'); }
}
