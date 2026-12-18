import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AppEnvironment,
  EnvironmentVariables,
  IntegrationMode,
  LogLevel,
} from './environment';

export interface SmtpSettings {
  readonly host: string;
  readonly port: number;
  /** Implicit TLS. */
  readonly secure: boolean;
  readonly user: string | null;
  readonly password: string | null;
}

export interface WebhookSettings {
  readonly url: string;
  readonly secret: string;
}

const MS_PER_HOUR = 60 * 60 * 1000;
const BYTES_PER_MIB = 1024 * 1024;

/** Typed, read-only view of the validated environment. Inject this instead of `ConfigService`. */
@Injectable()
export class AppConfig {
  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  get environment(): AppEnvironment {
    return this.config.get('APP_ENV', { infer: true });
  }

  get isProduction(): boolean {
    return this.environment === AppEnvironment.Production;
  }

  get port(): number {
    return this.config.get('PORT', { infer: true });
  }

  get publicUrl(): string {
    return this.config.get('PUBLIC_URL', { infer: true });
  }

  /** `scheme://host[:port]` of the public URL, as browsers send it in `Origin`. */
  get publicOrigin(): string {
    return new URL(this.publicUrl).origin;
  }

  get databaseUrl(): string {
    return this.config.get('DATABASE_URL', { infer: true });
  }

  get cookieSecure(): boolean {
    return this.config.get('COOKIE_SECURE', { infer: true });
  }

  get companyEmailDomain(): string {
    return this.config
      .get('COMPANY_EMAIL_DOMAIN', { infer: true })
      .toLowerCase();
  }

  /** Value for Express `trust proxy`: a list of addresses/CIDRs, or `false` when empty. */
  get trustedProxies(): string[] | false {
    const raw = this.config.get('TRUST_PROXY', { infer: true });
    const list = (raw ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    return list.length > 0 ? list : false;
  }

  get logLevel(): LogLevel {
    return this.config.get('LOG_LEVEL', { infer: true });
  }

  get sessionTtlMs(): number {
    return this.config.get('SESSION_HOURS', { infer: true }) * MS_PER_HOUR;
  }

  get invitationTtlMs(): number {
    return this.config.get('INVITATION_HOURS', { infer: true }) * MS_PER_HOUR;
  }

  get filesDir(): string {
    return this.config.get('FILES_DIR', { infer: true });
  }

  /** Where the built reader lives, or `null` when this deployment does not serve it. */
  get readerDir(): string | null {
    const dir = this.config.get('READER_DIR', { infer: true });
    return dir === undefined || dir === '' ? null : dir;
  }

  get maxUploadBytes(): number {
    return this.config.get('MAX_UPLOAD_MB', { infer: true }) * BYTES_PER_MIB;
  }

  get clamavEnabled(): boolean {
    return this.config.get('CLAMAV_ENABLED', { infer: true });
  }

  get clamdHost(): string {
    return this.config.get('CLAMD_HOST', { infer: true });
  }

  get clamdPort(): number {
    return this.config.get('CLAMD_PORT', { infer: true });
  }

  /** The SMTP server, or `null` when none is configured (development without a mail sink). */
  get smtp(): SmtpSettings | null {
    const host = this.config.get('SMTP_HOST', { infer: true });
    if (host === undefined) {
      return null;
    }
    return {
      host,
      port: this.config.get('SMTP_PORT', { infer: true }),
      secure: this.config.get('SMTP_SECURE', { infer: true }),
      user: this.config.get('SMTP_USER', { infer: true }) ?? null,
      password: this.config.get('SMTP_PASSWORD', { infer: true }) ?? null,
    };
  }

  get mailFrom(): string {
    return this.config.get('MAIL_FROM', { infer: true });
  }

  /** The n8n webhook, or `null` when events are not relayed. */
  get n8n(): WebhookSettings | null {
    const url = this.config.get('N8N_WEBHOOK', { infer: true });
    const secret = this.config.get('N8N_SECRET', { infer: true });
    return url === undefined || secret === undefined ? null : { url, secret };
  }

  get signatureMode(): IntegrationMode {
    return this.config.get('SIGNATURE_MODE', { infer: true });
  }

  get paymentMode(): IntegrationMode {
    return this.config.get('PAYMENT_MODE', { infer: true });
  }

  /** The key for the second-factor secrets; `null` outside production when none is set (a fixed development key is used then). */
  get mfaKey(): Buffer | null {
    const key = this.config.get('MFA_KEY', { infer: true });
    return key === undefined ? null : Buffer.from(key, 'base64');
  }

  get mfaGraceDays(): number {
    return this.config.get('MFA_GRACE_DAYS', { infer: true });
  }

  get mfaIssuer(): string {
    return this.config.get('MFA_ISSUER', { infer: true });
  }

  /** The port of the internal metrics listener, or `null` when it is off. */
  get metricsPort(): number | null {
    return this.config.get('METRICS_PORT', { infer: true }) ?? null;
  }
}
