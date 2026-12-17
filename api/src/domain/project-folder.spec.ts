import {
  FolderFile,
  layoutFolder,
  manifestLines,
  sectionOf,
  toWindowsText,
} from './project-folder';

function file(overrides: Partial<FolderFile> = {}): FolderFile {
  return {
    id: 'f1',
    name: 'a.pdf',
    purpose: 'document',
    size: 10,
    sha256: 'a'.repeat(64),
    linkedOn: '2026-01-10',
    ...overrides,
  };
}

describe('project folder (RN-DOC-06)', () => {
  it('puts models, sheets and everything else in their folders', () => {
    expect(sectionOf(file({ name: 'm.ifc', purpose: 'model' }))).toBe(
      '01 Modelos',
    );
    expect(sectionOf(file({ name: 'm.ifc', purpose: 'document' }))).toBe(
      '01 Modelos',
    );
    expect(
      sectionOf(
        file({ name: '1234-LIM-XX-01-DR-EST-0001_P01.pdf', purpose: 'sheet' }),
      ),
    ).toBe('02 Pranchas');
    expect(
      sectionOf(
        file({
          name: '1234-LIM-XX-01-DR-EST-0001_P01.PDF',
          purpose: 'document',
        }),
      ),
    ).toBe('02 Pranchas');
    expect(sectionOf(file({ name: 'planta.dwg' }))).toBe('02 Pranchas');
    expect(sectionOf(file({ name: 'contrato.pdf', purpose: 'contract' }))).toBe(
      '03 Documentos',
    );
    expect(sectionOf(file({ name: 'memorial.docx' }))).toBe('03 Documentos');
  });

  it('keeps both files of the same name, the newer one with its date', () => {
    const entries = layoutFolder([
      file({ id: 'new', linkedOn: '2026-02-01' }),
      file({ id: 'old', linkedOn: '2026-01-10' }),
      file({ id: 'newest', linkedOn: '2026-03-05' }),
    ]);

    expect(entries.map((entry) => [entry.fileId, entry.path])).toEqual([
      ['old', '03 Documentos/a.pdf'],
      ['new', '03 Documentos/a (2026-02-01).pdf'],
      ['newest', '03 Documentos/a (2026-03-05).pdf'],
    ]);
  });

  it('numbers files of the same name sent on the same day', () => {
    const entries = layoutFolder([
      file({ id: '1' }),
      file({ id: '2' }),
      file({ id: '3' }),
    ]);

    expect(entries.map((entry) => entry.path)).toEqual([
      '03 Documentos/a.pdf',
      '03 Documentos/a (2026-01-10).pdf',
      '03 Documentos/a (2026-01-10) 2.pdf',
    ]);
  });

  it('treats names that differ only by case as the same file (Windows)', () => {
    const entries = layoutFolder([
      file({ id: '1', name: 'Plano.PDF' }),
      file({ id: '2', name: 'plano.pdf' }),
    ]);
    expect(new Set(entries.map((entry) => entry.path.toLowerCase())).size).toBe(
      2,
    );
  });

  it('never produces a path outside its folder', () => {
    for (const entry of layoutFolder([
      file({ name: '..' }),
      file({ id: 'x', name: 'file' }),
    ])) {
      expect(entry.path.split('/')).toHaveLength(2);
      expect(entry.path).not.toContain('../');
    }
  });

  it('writes Windows text: byte order mark and CRLF', () => {
    const bytes = toWindowsText(['linha 1', 'linha 2']);
    expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
    expect(bytes.toString('utf8')).toBe('﻿linha 1\r\nlinha 2\r\n');
  });

  it('lists the hash and size of every file in the manifest', () => {
    const lines = manifestLines(layoutFolder([file()]), ['Project 1234']);
    expect(lines[0]).toBe('Project 1234');
    expect(lines).toContain(`${'a'.repeat(64)} | 10 | 03 Documentos/a.pdf`);
  });
});
