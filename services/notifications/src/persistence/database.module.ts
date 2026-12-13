import { Module, type DynamicModule } from '@nestjs/common';
import { PersistenceModule, type Environment } from '@roommate/persistence';
import { NotificationsRepositories } from './repositories.js';
import { NotificationPreferenceRepository } from './mongodb/repositories/notification_preference.repository.js';
import { ChannelEndpointRepository } from './mongodb/repositories/channel_endpoint.repository.js';
import { ReminderRepository } from './mongodb/repositories/reminder.repository.js';
import { NotificationRepository } from './mongodb/repositories/notification.repository.js';
import { DeliveryRepository } from './mongodb/repositories/delivery.repository.js';
import { DeliveryAttemptRepository } from './mongodb/repositories/delivery_attempt.repository.js';
import { DeliverySecretRepository } from './mongodb/repositories/delivery_secret.repository.js';
import { DigestRepository } from './mongodb/repositories/digest.repository.js';
import { DigestItemRepository } from './mongodb/repositories/digest_item.repository.js';
export { NotificationsRepositories } from './repositories.js';

@Module({})
export class DatabaseModule {
  static register(env:Environment = process.env):DynamicModule {
    return {
      module:DatabaseModule,
      imports:[
        PersistenceModule.register({ service:'notifications', directory:new URL('./', import.meta.url), stores:['mongodb'] }, env),
      ],
      providers:[NotificationPreferenceRepository, ChannelEndpointRepository, ReminderRepository, NotificationRepository, DeliveryRepository, DeliveryAttemptRepository, DeliverySecretRepository, DigestRepository, DigestItemRepository, NotificationsRepositories],
      exports:[NotificationPreferenceRepository, ChannelEndpointRepository, ReminderRepository, NotificationRepository, DeliveryRepository, DeliveryAttemptRepository, DeliverySecretRepository, DigestRepository, DigestItemRepository, NotificationsRepositories],
    };
  }
}
