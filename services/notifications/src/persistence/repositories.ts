import { Inject, Injectable } from '@nestjs/common';
import { ServiceConnections, getConnectionsToken, type Transactional } from '@roommate/persistence';
import { NotificationPreferenceRepository } from './mongodb/repositories/notification_preference.repository.js';
import { ChannelEndpointRepository } from './mongodb/repositories/channel_endpoint.repository.js';
import { ReminderRepository } from './mongodb/repositories/reminder.repository.js';
import { NotificationRepository } from './mongodb/repositories/notification.repository.js';
import { DeliveryRepository } from './mongodb/repositories/delivery.repository.js';
import { DeliveryAttemptRepository } from './mongodb/repositories/delivery_attempt.repository.js';
import { DeliverySecretRepository } from './mongodb/repositories/delivery_secret.repository.js';
import { DigestRepository } from './mongodb/repositories/digest.repository.js';
import { DigestItemRepository } from './mongodb/repositories/digest_item.repository.js';
import { MongoStore, getMongoStoreToken } from '@roommate/persistence';
import { createNotificationsMongo } from './repository-factories.js';

export interface NotificationsMongo {
  readonly notification_preference:NotificationPreferenceRepository;
  readonly channel_endpoint:ChannelEndpointRepository;
  readonly reminder:ReminderRepository;
  readonly notification:NotificationRepository;
  readonly delivery:DeliveryRepository;
  readonly delivery_attempt:DeliveryAttemptRepository;
  readonly delivery_secret:DeliverySecretRepository;
  readonly digest:DigestRepository;
  readonly digest_item:DigestItemRepository;
}

@Injectable()
export class NotificationsRepositories {
  readonly service = 'notifications' as const;
  readonly mongodb:Transactional<NotificationsMongo>;
  constructor(
    @Inject(getConnectionsToken('notifications')) private readonly connections:ServiceConnections,
    @Inject(getMongoStoreToken('notifications')) store:MongoStore,
    mongo_notification_preference:NotificationPreferenceRepository,
    mongo_channel_endpoint:ChannelEndpointRepository,
    mongo_reminder:ReminderRepository,
    mongo_notification:NotificationRepository,
    mongo_delivery:DeliveryRepository,
    mongo_delivery_attempt:DeliveryAttemptRepository,
    mongo_delivery_secret:DeliverySecretRepository,
    mongo_digest:DigestRepository,
    mongo_digest_item:DigestItemRepository,
  ) {
    this.mongodb = Object.freeze({
      notification_preference:mongo_notification_preference,
      channel_endpoint:mongo_channel_endpoint,
      reminder:mongo_reminder,
      notification:mongo_notification,
      delivery:mongo_delivery,
      delivery_attempt:mongo_delivery_attempt,
      delivery_secret:mongo_delivery_secret,
      digest:mongo_digest,
      digest_item:mongo_digest_item,
      transaction:<Result>(work:(repositories:NotificationsMongo) => Promise<Result>) => store.transaction(createNotificationsMongo, work),
    });
  }
  close():Promise<void> { return this.connections.close(); }
}
