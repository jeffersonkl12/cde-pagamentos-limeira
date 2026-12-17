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
  validateSync,
} from 'class-validator';

export enum AppEnvironment {
  Development = 'development',
  Test = 'test',
  Staging = 'staging',
  Production = 'production',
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
  return issues;
}

/** Rules that hold in every environment (spec SEG-18). */
function commonIssues(env: EnvironmentVariables): string[] {
  const proxy = (env.TRUST_PROXY ?? '').trim().toLowerCase();
  if (proxy === '*' || proxy === 'true') {
    return [
      'TRUST_PROXY must list the proxy address or CIDR, never "*" or "true"',
    ];
  }
  return [];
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
