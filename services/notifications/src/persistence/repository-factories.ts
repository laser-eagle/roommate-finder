import { MongoStore } from '@roommate/persistence';
import { NotificationPreferenceRepository } from './mongodb/repositories/notification_preference.repository.js';
import { ChannelEndpointRepository } from './mongodb/repositories/channel_endpoint.repository.js';
import { ReminderRepository } from './mongodb/repositories/reminder.repository.js';
import { NotificationRepository } from './mongodb/repositories/notification.repository.js';
import { DeliveryRepository } from './mongodb/repositories/delivery.repository.js';
import { DeliveryAttemptRepository } from './mongodb/repositories/delivery_attempt.repository.js';
import { DeliverySecretRepository } from './mongodb/repositories/delivery_secret.repository.js';
import { DigestRepository } from './mongodb/repositories/digest.repository.js';
import { DigestItemRepository } from './mongodb/repositories/digest_item.repository.js';

export function createNotificationsMongo(store:MongoStore) {
  return {
    notification_preference:new NotificationPreferenceRepository(store),
    channel_endpoint:new ChannelEndpointRepository(store),
    reminder:new ReminderRepository(store),
    notification:new NotificationRepository(store),
    delivery:new DeliveryRepository(store),
    delivery_attempt:new DeliveryAttemptRepository(store),
    delivery_secret:new DeliverySecretRepository(store),
    digest:new DigestRepository(store),
    digest_item:new DigestItemRepository(store),
  };
}
