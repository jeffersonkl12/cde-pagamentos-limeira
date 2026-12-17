import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppEnvironment, EnvironmentVariables, LogLevel } from './environment';

const MS_PER_HOUR = 60 * 60 * 1000;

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
}
