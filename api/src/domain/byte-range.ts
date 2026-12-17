export type ByteRangeResult =
  | { readonly kind: 'full' }
  | { readonly kind: 'partial'; readonly start: number; readonly end: number }
  | { readonly kind: 'unsatisfiable' };

const SINGLE_RANGE = /^bytes=(\d*)-(\d*)$/;

/**
 * Reads the `Range` header of a download (spec 8.3: IFC files are large and
 * the reader asks for parts). Only one range is served; a header with several
 * ranges, or one that is not `bytes`, is answered with the whole file, as HTTP allows.
 */
export function parseByteRange(
  header: string | undefined,
  size: number,
): ByteRangeResult {
  if (header === undefined) {
    return { kind: 'full' };
  }
  const match = SINGLE_RANGE.exec(header.trim());
  if (match === null) {
    return { kind: 'full' };
  }
  const first = match[1] ?? '';
  const last = match[2] ?? '';
  if (first === '' && last === '') {
    return { kind: 'full' };
  }
  if (first === '') {
    // "the last N bytes"
    const length = Number(last);
    if (length === 0 || size === 0) {
      return { kind: 'unsatisfiable' };
    }
    return {
      kind: 'partial',
      start: Math.max(size - length, 0),
      end: size - 1,
    };
  }
  const start = Number(first);
  if (start >= size) {
    return { kind: 'unsatisfiable' };
  }
  const end = last === '' ? size - 1 : Math.min(Number(last), size - 1);
  if (end < start) {
    return { kind: 'unsatisfiable' };
  }
  return { kind: 'partial', start, end };
}
