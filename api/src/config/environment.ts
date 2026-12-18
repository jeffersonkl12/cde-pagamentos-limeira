import 'reflect-metadata';
import { plainToInstance, Transform, Type } from 'class-transformer';
import type { TransformFnParams } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum AppEnvironment {
  Development = 'development',
  Test = 'test',
  Staging = 'staging',
  Production = 'production',
}

/**
 * How the signature of a contract and the payment of an installment happen
 * (spec RN-CTR-11): `manual` is Limeira recording what happened outside,
 * `simulated` is for development and tests only. The `provider` mode waits for
 * decisions D-04 and D-05.
 */
export enum IntegrationMode {
  Manual = 'manual',
  Simulated = 'simulated',
}

export enum LogLevel {
  Error = 'error',
  Warn = 'warn',
  Info = 'info',
  Debug = 'debug',
}

const POSTGRES_URL_PATTERN = /^postgres(ql)?:\/\/\S+$/;
const MIN_PRODUCTION_DB_PASSWORD_LENGTH = 24;
const MIN_PORT = 1024;
const MAX_PORT = 65535;
const DEFAULT_PORT = 38201;
const DEFAULT_SESSION_HOURS = 72;
const DEFAULT_INVITATION_HOURS = 72;
const MAX_HOURS = 24 * 30;
const DEFAULT_FILES_DIR = '/data/files';
const DEFAULT_MAX_UPLOAD_MB = 500;
const MAX_UPLOAD_MB_LIMIT = 2048;
const DEFAULT_CLAMD_PORT = 3310;
const DEFAULT_SMTP_PORT = 587;
const DEFAULT_MAIL_FROM = 'cde@limeira.eng.br';
const MIN_WEBHOOK_SECRET_LENGTH = 16;

function toBoolean(params: TransformFnParams): unknown {
  const raw: unknown = params.value;
  if (raw === 'true') {
    return true;
  }
  if (raw === 'false') {
    return false;
  }
  return raw;
}

/**
 * Every environment variable the API reads. This is the single place where
 * `process.env` becomes typed configuration (docs/RULER.md, section 3).
 */
export class EnvironmentVariables {
  @IsEnum(AppEnvironment)
  APP_ENV!: AppEnvironment;

  @Type(() => Number)
  @IsInt()
  @Min(MIN_PORT)
  @Max(MAX_PORT)
  PORT: number = DEFAULT_PORT;

  @IsUrl({ require_tld: false, require_protocol: true })
  PUBLIC_URL!: string;

  /** Connection of the application role: DML only, no DDL (spec SEG-15). */
  @Matches(POSTGRES_URL_PATTERN)
  DATABASE_URL!: string;

  @Transform(toBoolean)
  @IsBoolean()
  COOKIE_SECURE!: boolean;

  /** E-mail domain that identifies Limeira staff accounts. */
  @IsString()
  @IsNotEmpty()
  COMPANY_EMAIL_DOMAIN!: string;

  /** Address or CIDR list of the reverse proxy. Empty means "trust no proxy". */
  @IsOptional()
  @IsString()
  TRUST_PROXY?: string;

  @IsEnum(LogLevel)
  LOG_LEVEL: LogLevel = LogLevel.Info;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_HOURS)
  SESSION_HOURS: number = DEFAULT_SESSION_HOURS;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_HOURS)
  INVITATION_HOURS: number = DEFAULT_INVITATION_HOURS;

  /** Directory of the uploaded files: a volume, on the same filesystem as its own `tmp` folder. */
  @IsString()
  @IsNotEmpty()
  FILES_DIR: string = DEFAULT_FILES_DIR;

  /** Folder with the built IFC reader (built from `reader/`), served under `/leitor/`; empty means "do not serve it" (spec INF-14). */
  @IsOptional()
  @IsString()
  READER_DIR?: string;

  /** Largest accepted upload, in MiB (spec RN-DOC-01). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_MB_LIMIT)
  MAX_UPLOAD_MB: number = DEFAULT_MAX_UPLOAD_MB;

  /** Quarantine the client's uploads until ClamAV scans them (spec decision D-12). */
  @Transform(toBoolean)
  @IsBoolean()
  CLAMAV_ENABLED: boolean = false;

  @IsString()
  @IsNotEmpty()
  CLAMD_HOST: string = 'clamav';

  @Type(() => Number)
  @IsInt()
  @Min(MIN_PORT)
  @Max(MAX_PORT)
  CLAMD_PORT: number = DEFAULT_CLAMD_PORT;

  /** SMTP server for invitations, password resets and critical reminders (spec 9.4). Required in production. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  SMTP_HOST?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PORT)
  SMTP_PORT: number = DEFAULT_SMTP_PORT;

  /** Implicit TLS (port 465 style); otherwise STARTTLS is used when the server offers it. */
  @Transform(toBoolean)
  @IsBoolean()
  SMTP_SECURE: boolean = false;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASSWORD?: string;

  @IsString()
  @IsNotEmpty()
  MAIL_FROM: string = DEFAULT_MAIL_FROM;

  /** Where the events go for n8n (spec 9.3). Empty means "no n8n". */
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  N8N_WEBHOOK?: string;

  /** Signs the webhook body (`X-CDE-Assinatura`) and goes in `X-CDE-Segredo`. */
  @IsOptional()
  @IsString()
  @MinLength(MIN_WEBHOOK_SECRET_LENGTH)
  N8N_SECRET?: string;

  @IsEnum(IntegrationMode)
  SIGNATURE_MODE: IntegrationMode = IntegrationMode.Manual;

  @IsEnum(IntegrationMode)
  PAYMENT_MODE: IntegrationMode = IntegrationMode.Manual;

  /** 32 random bytes in base64: encrypts the second-factor secrets stored in the database (spec SEG-16, SEG-10). */
  @IsOptional()
  @Matches(/^[A-Za-z0-9+/]{43}=$/)
  MFA_KEY?: string;

  /** Days a Limeira master or manager may sign in without a second factor, counted from the first sign-in (spec D-07). */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(90)
  MFA_GRACE_DAYS: number = 7;

  /** Port of the internal-only `/metrics` listener (spec OP-03); unset turns it off. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1024)
  @Max(65535)
  METRICS_PORT?: number;

  /** The name authenticator apps show next to the account. */
  @IsString()
  @IsNotEmpty()
  MFA_ISSUER: string = 'CDE Limeira';
}

/** Variables read by the one-shot migration process only. */
export class MigrationEnvironmentVariables {
  /** Connection of the migrator role, which owns the schema. */
  @Matches(POSTGRES_URL_PATTERN)
  DATABASE_MIGRATION_URL!: string;
}

type RawEnvironment = Record<string, unknown>;

function withoutEmptyValues(raw: RawEnvironment): RawEnvironment {
  return Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== ''),
  );
}

function describeErrors<T extends object>(instance: T): string[] {
  return validateSync(instance, {
    skipMissingProperties: false,
    forbidUnknownValues: true,
  }).map(
    (error) =>
      `${error.property}: ${Object.values(error.constraints ?? {}).join('; ')}`,
  );
}

function passwordOf(connectionUrl: string): string {
  try {
    return decodeURIComponent(new URL(connectionUrl).password);
  } catch {
    return '';
  }
}

/** Rules that depend on the environment itself (spec INF-08). */
function productionIssues(env: EnvironmentVariables): string[] {
  if (env.APP_ENV !== AppEnvironment.Production) {
    return [];
  }
  const issues: string[] = [];
  if (!env.COOKIE_SECURE) {
    issues.push('COOKIE_SECURE must be true in production');
  }
  if (passwordOf(env.DATABASE_URL).length < MIN_PRODUCTION_DB_PASSWORD_LENGTH) {
    issues.push(
      `the DATABASE_URL password must have at least ${MIN_PRODUCTION_DB_PASSWORD_LENGTH} characters in production`,
    );
  }
  if (!env.PUBLIC_URL.startsWith('https://')) {
    issues.push('PUBLIC_URL must use https in production');
  }
  if (env.SMTP_HOST === undefined) {
    issues.push('SMTP_HOST is required in production');
  }
  if (env.SIGNATURE_MODE === IntegrationMode.Simulated) {
    issues.push('SIGNATURE_MODE must not be "simulated" in production');
  }
  if (env.PAYMENT_MODE === IntegrationMode.Simulated) {
    issues.push('PAYMENT_MODE must not be "simulated" in production');
  }
  if (env.MFA_KEY === undefined) {
    issues.push('MFA_KEY is required in production (openssl rand -base64 32)');
  }
  return issues;
}

/** Rules that hold in every environment (spec SEG-18). */
function commonIssues(env: EnvironmentVariables): string[] {
  const issues: string[] = [];
  const proxy = (env.TRUST_PROXY ?? '').trim().toLowerCase();
  if (proxy === '*' || proxy === 'true') {
    issues.push(
      'TRUST_PROXY must list the proxy address or CIDR, never "*" or "true"',
    );
  }
  if (env.N8N_WEBHOOK !== undefined && env.N8N_SECRET === undefined) {
    issues.push('N8N_SECRET is required when N8N_WEBHOOK is set');
  }
  if (env.SMTP_USER !== undefined && env.SMTP_PASSWORD === undefined) {
    issues.push('SMTP_PASSWORD is required when SMTP_USER is set');
  }
  return issues;
}

function fail(issues: string[]): never {
  throw new Error(
    `Invalid environment configuration:\n- ${issues.join('\n- ')}`,
  );
}

/** Fail-fast validation used by `ConfigModule` at startup (spec INF-08). */
export function validateEnvironment(raw: RawEnvironment): RawEnvironment {
  const env = plainToInstance(EnvironmentVariables, withoutEmptyValues(raw), {
    exposeDefaultValues: true,
  });
  const errors = describeErrors(env);
  if (errors.length > 0) {
    fail(errors);
  }
  const issues = [...commonIssues(env), ...productionIssues(env)];
  if (issues.length > 0) {
    fail(issues);
  }
  return { ...env };
}

export function readMigrationEnvironment(
  raw: RawEnvironment,
): MigrationEnvironmentVariables {
  const env = plainToInstance(
    MigrationEnvironmentVariables,
    withoutEmptyValues(raw),
  );
  const errors = describeErrors(env);
  if (errors.length > 0) {
    fail(errors);
  }
  return env;
}
