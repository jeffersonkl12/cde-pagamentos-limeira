import type { ValueTransformer } from 'typeorm';

/**
 * PostgreSQL returns `bigint` as a string. Money is in cents and stays far
 * below 2^53, so it is read back as a number.
 */
export const bigintTransformer: ValueTransformer = {
  to: (value: number | null): number | null => value,
  from: (value: string | null): number | null =>
    value === null ? null : Number(value),
};
