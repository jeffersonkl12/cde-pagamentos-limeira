import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import type { TransformFnParams } from 'class-transformer';
import { IsEmail, MaxLength } from 'class-validator';

const EMAIL_MAX_LENGTH = 254;

function normalize(params: TransformFnParams): unknown {
  const raw: unknown = params.value;
  return typeof raw === 'string' ? raw.trim().toLowerCase() : raw;
}

/** An e-mail address, trimmed and lower-cased before validation. */
export function EmailField(): PropertyDecorator {
  return applyDecorators(
    Transform(normalize),
    IsEmail(),
    MaxLength(EMAIL_MAX_LENGTH),
  );
}
