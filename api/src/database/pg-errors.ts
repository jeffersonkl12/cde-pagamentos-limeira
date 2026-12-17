const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

interface PgError {
  readonly code: string;
  readonly constraint?: string;
}

function isPgError(error: unknown): error is PgError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  );
}

/** TypeORM wraps driver errors; the Postgres error sits in `driverError`. */
function unwrap(error: unknown): PgError | undefined {
  if (typeof error === 'object' && error !== null && 'driverError' in error) {
    const inner: unknown = error.driverError;
    if (isPgError(inner)) {
      return inner;
    }
  }
  return isPgError(error) ? error : undefined;
}

/** The violated constraint name when `error` is a unique violation, otherwise `undefined`. */
export function uniqueViolation(error: unknown): string | undefined {
  const pg = unwrap(error);
  return pg?.code === UNIQUE_VIOLATION ? (pg.constraint ?? '') : undefined;
}

export function isCheckViolation(error: unknown): boolean {
  return unwrap(error)?.code === CHECK_VIOLATION;
}
