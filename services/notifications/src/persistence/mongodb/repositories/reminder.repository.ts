import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { Reminder } from '../models/reminder.js';

@Injectable()
export class ReminderRepository extends DocumentRepository<Reminder> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'reminder'); }
}
