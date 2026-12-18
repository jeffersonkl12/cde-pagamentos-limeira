export { CommonModule } from './common.module';
export { DomainError } from './errors/domain-error';
export type { DomainErrorOptions, JsonValue } from './errors/domain-error';
export { ERROR_CATALOG } from './errors/error-catalog';
export type { ErrorCode } from './errors/error-catalog';
export type { ErrorBody } from './errors/all-exceptions.filter';
export {
  API_PREFIX,
  SESSION_COOKIE,
  buildOpenApiDocument,
  configureApp,
} from './http/configure-app';
export { EmailField } from './http/email-field.decorator';
export { IfMatchVersion } from './http/if-match.decorator';
export {
  DEFAULT_PAGE_SIZE,
  PageQuery,
  decodeCursor,
  encodeCursor,
  toPage,
} from './http/pagination';
export type { KeysetPosition, Page } from './http/pagination';
export { SafeText } from './http/safe-text.decorator';
export { RequestContext } from './http/request-context.service';
export { createJsonLogger } from './logging/json-logger';
export { Authorize, POLICY_KEY } from './security/authorize.decorator';
export {
  ALLOW_SETUP_ONLY_KEY,
  AllowSetupOnly,
  IS_PUBLIC_KEY,
  Public,
} from './security/policy.decorators';
export { readSessionCookie } from './security/session-cookie';
export {
  CurrentActor,
  requestActor,
  setRequestActor,
} from './security/request-actor';
export { PolicyCoverage } from './security/policy-coverage.service';
