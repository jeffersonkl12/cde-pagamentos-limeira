import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import type { TransformFnParams } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Quotes, angle brackets and backticks: the front interpolates names into HTML (spec SEG-08). */
const SAFE_TEXT_PATTERN = /^[^"<>`]*$/;
const DEFAULT_MAX_LENGTH = 200;

function trim(params: TransformFnParams): unknown {
  const raw: unknown = params.value;
  return typeof raw === 'string' ? raw.trim() : raw;
}

/**
 * A trimmed, non-empty, bounded text with no markup characters. Use for every
 * free-text field that the front may render (names, titles, cities).
 */
export function SafeText(
  maxLength: number = DEFAULT_MAX_LENGTH,
): PropertyDecorator {
  return applyDecorators(
    Transform(trim),
    IsString(),
    MinLength(1),
    MaxLength(maxLength),
    Matches(SAFE_TEXT_PATTERN, {
      message: 'must not contain quotes, < > or backticks',
    }),
  );
}
