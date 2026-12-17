import { ERROR_CATALOG, ErrorCode } from './error-catalog';

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface DomainErrorOptions {
  /** Business rule that refused the operation, such as `RN-APR-04`. */
  readonly rule?: string;
  readonly details?: { readonly [key: string]: JsonValue };
  /** Overrides the catalog text when a rule needs a more specific pt-BR message. */
  readonly message?: string;
}

/** An expected refusal. The exception filter turns it into the API error body. */
export class DomainError extends Error {
  readonly status: number;
  readonly rule?: string;
  readonly details?: { readonly [key: string]: JsonValue };

  constructor(
    readonly code: ErrorCode,
    options: DomainErrorOptions = {},
  ) {
    super(options.message ?? ERROR_CATALOG[code].message);
    this.name = 'DomainError';
    this.status = ERROR_CATALOG[code].status;
    this.rule = options.rule;
    this.details = options.details;
  }
}
