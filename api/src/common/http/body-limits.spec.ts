import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Longest list a command may carry (spec SEG-19). */
const MAX_LIST_ITEMS = 200;
const SOURCE_ROOT = join(__dirname, '..', '..');

function dtoFiles(): string[] {
  return readdirSync(SOURCE_ROOT, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.dto.ts'))
    .map((name) => join(SOURCE_ROOT, name));
}

/** The decorators stacked on each property that accepts a list. */

describe('body limits (SEG-19)', () => {
  const files = dtoFiles();

  it('finds the request DTOs', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files.map((file) => [file.slice(SOURCE_ROOT.length + 1), file]))(
    'caps every list in %s',
    (_name, file) => {
      const source = readFileSync(file, 'utf8');
      const lines = source.split('\n');
      lines.forEach((line, index) => {
        if (!line.includes('@IsArray(')) {
          return;
        }
        // The decorators of one property sit together, above its declaration.
        let start = index;
        while (start > 0 && (lines[start - 1] ?? '').trim().startsWith('@')) {
          start -= 1;
        }
        let end = index;
        while ((lines[end + 1] ?? '').trim().startsWith('@')) {
          end += 1;
        }
        const decorators = lines.slice(start, end + 1).join('\n');
        const cap = /@ArrayMaxSize\(\s*([^)]+?)\s*\)/.exec(decorators);

        expect({ line: index + 1, capped: cap !== null }).toEqual({
          line: index + 1,
          capped: true,
        });
        const named = new RegExp(`const ${cap?.[1]} = (\\d+);`).exec(source);
        const value = Number(named?.[1] ?? cap?.[1]);
        // A cap that is neither a number nor a constant of the file (such as `DISCIPLINES.length`) is bounded by a closed list.
        if (Number.isFinite(value)) {
          expect(value).toBeLessThanOrEqual(MAX_LIST_ITEMS);
        }
      });
    },
  );
});
