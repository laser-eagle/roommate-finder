import { Inject, Injectable } from '@nestjs/common';
import { DocumentRepository, MongoStore, getMongoStoreToken } from '@roommate/persistence';
import type { ChannelEndpoint } from '../models/channel_endpoint.js';

@Injectable()
export class ChannelEndpointRepository extends DocumentRepository<ChannelEndpoint> {
  constructor(@Inject(getMongoStoreToken('notifications')) store:MongoStore) { super(store, 'channel_endpoint'); }
}
