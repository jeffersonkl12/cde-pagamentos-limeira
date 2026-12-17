import { DomainError, JsonValue } from '@common';
import { isCheckViolation, uniqueViolation } from '@database';

export interface UniqueRule {
  /** Part of the constraint or index name that Postgres reports. */
  readonly constraint: string;
  readonly field: string;
  readonly rule: string;
}

function fieldError(field: string, rule: string): { [key: string]: JsonValue } {
  return { fields: [{ field, rules: [rule] }] };
}

/**
 * Turns the database's last line of defence into the API's answer: a unique
 * violation becomes `409` naming the field, a check violation raised by a
 * trigger becomes `422`. Anything else is rethrown untouched (and becomes a
 * generic 500, never leaking SQL).
 */
export function translateDatabaseError(
  error: unknown,
  known: readonly UniqueRule[],
): never {
  const violated = uniqueViolation(error);
  if (violated !== undefined) {
    const match = known.find((entry) => violated.includes(entry.constraint));
    throw new DomainError('conflict', {
      ...(match === undefined
        ? {}
        : { rule: match.rule, details: fieldError(match.field, 'taken') }),
    });
  }
  if (isCheckViolation(error)) {
    throw new DomainError('validation_failed', {
      details: fieldError('record', 'rejected'),
    });
  }
  throw error;
}
