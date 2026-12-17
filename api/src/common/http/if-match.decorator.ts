import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '../errors/domain-error';

const VERSION_PATTERN = /^"?(\d{1,9})"?$/;

/**
 * Reads the record version from `If-Match` (spec 8.2, optimistic locking for
 * registers). A missing or malformed header is a validation error: an edit
 * without a version could silently overwrite someone else's change.
 */
export const IfMatchVersion = createParamDecorator(
  (_data: unknown, context: ExecutionContext): number => {
    const request = context.switchToHttp().getRequest<Request>();
    const match = VERSION_PATTERN.exec(request.header('if-match') ?? '');
    if (!match) {
      throw new DomainError('validation_failed', {
        details: { fields: [{ field: 'If-Match', rules: ['required'] }] },
      });
    }
    return Number(match[1]);
  },
);
