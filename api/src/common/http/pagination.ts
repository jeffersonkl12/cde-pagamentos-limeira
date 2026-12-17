import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DomainError } from '../errors/domain-error';

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;
const CURSOR_MAX_LENGTH = 200;

/** `?limit=&cursor=` of spec 8.2 (maximum 200). */
export class PageQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit: number = DEFAULT_PAGE_SIZE;

  @IsOptional()
  @IsString()
  @MaxLength(CURSOR_MAX_LENGTH)
  cursor?: string;
}

export interface Page<T> {
  readonly items: T[];
  /** Pass it back as `cursor` to get the next page; absent on the last page. */
  readonly nextCursor?: string;
}

/** Position of the last row seen, for lists ordered by a text sort key and then by id. */
export interface KeysetPosition {
  readonly sortKey: string;
  readonly id: string;
}

export function encodeCursor(position: KeysetPosition): string {
  return Buffer.from(JSON.stringify(position)).toString('base64url');
}

function isKeysetPosition(value: unknown): value is KeysetPosition {
  return (
    typeof value === 'object' &&
    value !== null &&
    'sortKey' in value &&
    typeof value.sortKey === 'string' &&
    'id' in value &&
    typeof value.id === 'string'
  );
}

export function decodeCursor(
  cursor: string | undefined,
): KeysetPosition | undefined {
  if (cursor === undefined) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    );
    if (isKeysetPosition(parsed)) {
      return parsed;
    }
  } catch {
    // Falls through to the validation error below.
  }
  throw new DomainError('validation_failed', {
    details: { fields: [{ field: 'cursor', rules: ['invalid'] }] },
  });
}

/**
 * Builds a page from rows fetched with `limit + 1`: the extra row only tells
 * whether another page exists, and is never returned.
 */
export function toPage<T>(
  rows: readonly T[],
  limit: number,
  positionOf: (row: T) => KeysetPosition,
): Page<T> {
  if (rows.length <= limit) {
    return { items: [...rows] };
  }
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return last === undefined
    ? { items }
    : { items, nextCursor: encodeCursor(positionOf(last)) };
}
