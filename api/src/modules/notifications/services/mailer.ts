export interface MailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/**
 * The way e-mail leaves the system. The SMTP implementation is the only one in
 * production; tests replace it with one that keeps the messages.
 */
export abstract class Mailer {
  /** False when no mail server is configured: the outbox then keeps the messages. */
  abstract get enabled(): boolean;

  /** Rejects when the server did not accept the message. */
  abstract send(message: MailMessage): Promise<void>;
}
