import { parseByteRange } from './byte-range';

describe('parseByteRange', () => {
  it('serves the whole file without a Range header or with one it does not understand', () => {
    expect(parseByteRange(undefined, 100)).toEqual({ kind: 'full' });
    expect(parseByteRange('items=0-5', 100)).toEqual({ kind: 'full' });
    expect(parseByteRange('bytes=0-5,10-20', 100)).toEqual({ kind: 'full' });
    expect(parseByteRange('bytes=-', 100)).toEqual({ kind: 'full' });
  });

  it('reads a closed, an open and a suffix range', () => {
    expect(parseByteRange('bytes=0-9', 100)).toEqual({
      kind: 'partial',
      start: 0,
      end: 9,
    });
    expect(parseByteRange('bytes=90-', 100)).toEqual({
      kind: 'partial',
      start: 90,
      end: 99,
    });
    expect(parseByteRange('bytes=-10', 100)).toEqual({
      kind: 'partial',
      start: 90,
      end: 99,
    });
  });

  it('cuts a range that goes past the end', () => {
    expect(parseByteRange('bytes=50-500', 100)).toEqual({
      kind: 'partial',
      start: 50,
      end: 99,
    });
    expect(parseByteRange('bytes=-500', 100)).toEqual({
      kind: 'partial',
      start: 0,
      end: 99,
    });
  });

  it('refuses what cannot be satisfied', () => {
    expect(parseByteRange('bytes=100-', 100)).toEqual({
      kind: 'unsatisfiable',
    });
    expect(parseByteRange('bytes=20-10', 100)).toEqual({
      kind: 'unsatisfiable',
    });
    expect(parseByteRange('bytes=-0', 100)).toEqual({ kind: 'unsatisfiable' });
    expect(parseByteRange('bytes=0-0', 0)).toEqual({ kind: 'unsatisfiable' });
  });

  it('serves any range of a file of any size inside the file (property)', () => {
    for (let size = 1; size <= 40; size += 1) {
      for (let start = 0; start < size + 3; start += 1) {
        for (let end = 0; end < size + 3; end += 1) {
          const result = parseByteRange(`bytes=${start}-${end}`, size);
          if (result.kind === 'partial') {
            expect(result.start).toBeLessThanOrEqual(result.end);
            expect(result.end).toBeLessThan(size);
            expect(result.start).toBe(start);
          }
        }
      }
    }
  });
});
