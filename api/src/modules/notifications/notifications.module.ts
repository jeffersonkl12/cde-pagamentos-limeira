import { Module } from '@nestjs/common';
import { NoticesController } from './notices.controller';
import { Mailer } from './services/mailer';
import { NoticesService } from './services/notices.service';
import { OutboxDispatcher } from './services/outbox-dispatcher.service';
import { SmtpMailer } from './services/smtp-mailer.service';
import { WebhookSender } from './services/webhook-sender.service';

@Module({
  controllers: [NoticesController],
  providers: [
    NoticesService,
    OutboxDispatcher,
    WebhookSender,
    { provide: Mailer, useClass: SmtpMailer },
  ],
  exports: [NoticesService, OutboxDispatcher, Mailer, WebhookSender],
})
export class NotificationsModule {}
