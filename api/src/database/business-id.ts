import type { EntityManager } from 'typeorm';

const DEFAULT_DIGITS = 4;

/**
 * The next business id of a series, such as `PROP-2026-0032` (spec RN-PRO-11).
 * The counter is an atomic upsert in the database, so concurrent callers never
 * get the same number, and a rolled-back transaction gives its number back.
 * `year` is 0 for series that do not restart every year.
 */
export async function nextBusinessId(
  manager: EntityManager,
  series: string,
  prefix: string,
  year: number,
  digits: number = DEFAULT_DIGITS,
): Promise<string> {
  const rows: { n: string }[] = await manager.query(
    `SELECT next_sequence($1, $2) AS n`,
    [series, year],
  );
  const number = String(rows[0]?.n ?? '0').padStart(digits, '0');
  return year === 0 ? `${prefix}-${number}` : `${prefix}-${year}-${number}`;
}
