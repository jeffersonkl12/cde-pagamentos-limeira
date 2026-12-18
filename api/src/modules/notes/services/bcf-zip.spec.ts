import { ZipFile } from 'yazl';
import { BcfZipFailure, readBcfZip, writeBcfZip } from './bcf-zip';

function zipOf(
  entries: readonly { path: string; content: Buffer }[],
): Promise<Buffer> {
  return new Promise((resolve) => {
    const zip = new ZipFile();
    for (const entry of entries) {
      zip.addBuffer(entry.content, entry.path);
    }
    const chunks: Buffer[] = [];
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
    zip.end();
  });
}

async function reasonOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof BcfZipFailure ? error.reason : 'other';
  }
  return 'none';
}

describe('BCF zip', () => {
  it('round-trips text entries and skips what is not XML', async () => {
    const content = await zipOf([
      { path: 'bcf.version', content: Buffer.from('<Version/>') },
      { path: 'a/markup.bcf', content: Buffer.from('<Markup/>') },
      { path: 'a/shot.png', content: Buffer.from([1, 2, 3]) },
    ]);

    const files = await readBcfZip(content);

    expect([...files.keys()].sort()).toEqual(['a/markup.bcf', 'bcf.version']);
    expect(files.get('a/markup.bcf')).toBe('<Markup/>');
  });

  it('writes a zip that reads back', async () => {
    const files = await readBcfZip(
      await writeBcfZip([{ path: 'bcf.version', text: 'ação' }]),
    );

    expect(files.get('bcf.version')).toBe('ação');
  });

  it('refuses what is not a zip', async () => {
    expect(await reasonOf(readBcfZip(Buffer.from('plain text')))).toBe(
      'not_a_zip',
    );
  });

  it('refuses an entry that expands too much, however small it is stored', async () => {
    const content = await zipOf([
      { path: 'a/markup.bcf', content: Buffer.alloc(3 * 1024 * 1024, 0x61) },
    ]);

    expect(content.length).toBeLessThan(100 * 1024);
    expect(await reasonOf(readBcfZip(content))).toBe('entry_too_large');
  });

  it('refuses a zip with too many entries', async () => {
    const entries = Array.from({ length: 5001 }, (_unused, index) => ({
      path: `n${index}.txt`,
      content: Buffer.from('x'),
    }));

    expect(await reasonOf(readBcfZip(await zipOf(entries)))).toBe(
      'too_many_entries',
    );
  });
});
