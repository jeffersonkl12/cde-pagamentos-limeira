import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { AppConfig } from '@config';
import { MailMessage, Mailer } from './mailer';

const CONNECTION_TIMEOUT_MS = 15_000;
const SOCKET_TIMEOUT_MS = 30_000;

@Injectable()
export class SmtpMailer extends Mailer {
  private transporter: Transporter | null = null;

  constructor(private readonly config: AppConfig) {
    super();
  }

  get enabled(): boolean {
    return this.config.smtp !== null;
  }

  async send(message: MailMessage): Promise<void> {
    const transporter = this.connection();
    await transporter.sendMail({
      from: this.config.mailFrom,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  }

  private connection(): Transporter {
    if (this.transporter !== null) {
      return this.transporter;
    }
    const smtp = this.config.smtp;
    if (smtp === null) {
      throw new Error('No SMTP server is configured');
    }
    this.transporter = createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth:
        smtp.user === null || smtp.password === null
          ? undefined
          : { user: smtp.user, pass: smtp.password },
      connectionTimeout: CONNECTION_TIMEOUT_MS,
      socketTimeout: SOCKET_TIMEOUT_MS,
    });
    return this.transporter;
  }
}
