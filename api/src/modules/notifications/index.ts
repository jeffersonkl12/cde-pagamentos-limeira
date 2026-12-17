export { NotificationsModule } from './notifications.module';
export { NoticesService } from './services/notices.service';
export type { NewNotice } from './services/notices.service';
export {
  OutboxDispatcher,
  EMAIL_KINDS,
} from './services/outbox-dispatcher.service';
export type { DispatchReport } from './services/outbox-dispatcher.service';
export { Mailer } from './services/mailer';
export type { MailMessage } from './services/mailer';
export { WebhookSender, signBody } from './services/webhook-sender.service';
export { renderEmail } from './templates/email-templates';
export type { EmailContent, EmailContext } from './templates/email-templates';
