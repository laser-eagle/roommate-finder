import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { NotificationPreference } from '../models/notification_preference.js';

@Injectable()
export class NotificationPreferenceRepository extends DocumentRepository<NotificationPreference> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'notification_preference'); }
}
