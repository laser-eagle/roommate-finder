import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { AnalyticsEvent } from '../models/analytics_event.js';

@Injectable()
export class AnalyticsEventRepository extends DocumentRepository<AnalyticsEvent> {
  constructor(@Inject(getMongoStoreToken('analytics')) store:MongoStore) { super(store, 'analytics_event'); }
}
