import { ValidationError, ValidationPipe } from '@nestjs/common';
import { DomainError, JsonValue } from '../errors/domain-error';

interface FieldIssue {
  readonly field: string;
  readonly rules: string[];
}

function collect(errors: ValidationError[], parent = ''): FieldIssue[] {
  return errors.flatMap((error) => {
    const field =
      parent === '' ? error.property : `${parent}.${error.property}`;
    const own: FieldIssue[] = error.constraints
      ? [{ field, rules: Object.keys(error.constraints) }]
      : [];
    return [...own, ...collect(error.children ?? [], field)];
  });
}

/**
 * Strict input validation (spec 2.1 item 3): unknown fields are rejected, not
 * silently dropped. The error lists field names and rule ids only, never the
 * submitted values.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    exceptionFactory: (errors: ValidationError[]): DomainError => {
      const fields: JsonValue[] = collect(errors).map((issue) => ({
        field: issue.field,
        rules: issue.rules,
      }));
      return new DomainError('validation_failed', { details: { fields } });
    },
  });
}
