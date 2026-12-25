import { Module } from "@nestjs/common";
import { ExpoPushClient } from "./expo-push.client";
import { PushNotificationsQueue } from "./push-notifications.queue";
import { PushNotificationsService } from "./push-notifications.service";
import { PushTokensService } from "./push-tokens.service";

@Module({
  providers: [PushTokensService, ExpoPushClient, PushNotificationsQueue, PushNotificationsService],
  exports: [PushTokensService, PushNotificationsService],
})
export class NotificationsModule {}
