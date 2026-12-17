import { extensionOf } from './file-types';

/**
 * Layout of the project folder download (spec RN-DOC-06): which folder each
 * file goes to and how two files with the same name keep both.
 */

export const FOLDER_SECTIONS = {
  models: '01 Modelos',
  sheets: '02 Pranchas',
  documents: '03 Documentos',
  record: '04 Registro',
} as const;

export interface FolderFile {
  readonly id: string;
  readonly name: string;
  readonly purpose: string;
  readonly size: number;
  readonly sha256: string;
  /** Day the file was linked; the newer of two equal names carries it in its name. */
  readonly linkedOn: string;
}

export interface FolderEntry {
  readonly fileId: string;
  /** Path inside the zip, with `/` and no `..`. */
  readonly path: string;
  readonly size: number;
  readonly sha256: string;
}

export function sectionOf(file: Pick<FolderFile, 'name' | 'purpose'>): string {
  const extension = extensionOf(file.name);
  if (file.purpose === 'model' || extension === 'ifc') {
    return FOLDER_SECTIONS.models;
  }
  if (
    file.purpose === 'sheet' ||
    file.name.toLowerCase().includes('-dr-') ||
    extension === 'dwg' ||
    extension === 'dxf'
  ) {
    return FOLDER_SECTIONS.sheets;
  }
  return FOLDER_SECTIONS.documents;
}

function withSuffix(name: string, suffix: string): string {
  const extension = extensionOf(name);
  if (extension === '') {
    return `${name} ${suffix}`;
  }
  return `${name.slice(0, -(extension.length + 1))} ${suffix}.${extension}`;
}

/** Places every file, oldest first, so the oldest keeps the plain name and the newer ones carry their date. */
export function layoutFolder(files: readonly FolderFile[]): FolderEntry[] {
  const ordered = files
    .map((file, index) => ({ file, index }))
    .sort(
      (a, b) =>
        a.file.linkedOn.localeCompare(b.file.linkedOn) || a.index - b.index,
    )
    .map(({ file }) => file);
  const taken = new Set<string>();
  const entries: FolderEntry[] = [];
  for (const file of ordered) {
    const section = sectionOf(file);
    let name = file.name;
    let attempt = 1;
    while (taken.has(`${section}/${name}`.toLowerCase())) {
      const suffix =
        attempt === 1 ? `(${file.linkedOn})` : `(${file.linkedOn}) ${attempt}`;
      name = withSuffix(file.name, suffix);
      attempt += 1;
    }
    taken.add(`${section}/${name}`.toLowerCase());
    entries.push({
      fileId: file.id,
      path: `${section}/${name}`,
      size: file.size,
      sha256: file.sha256,
    });
  }
  return entries;
}

const BYTE_ORDER_MARK = '﻿';

/** Text files for Windows readers: UTF-8 with a byte order mark and CRLF line ends (spec RN-DOC-06). */
export function toWindowsText(lines: readonly string[]): Buffer {
  return Buffer.from(`${BYTE_ORDER_MARK}${lines.join('\r\n')}\r\n`, 'utf8');
}

/** `SHA-256  bytes  path`, one line per file, so the receiver can check what arrived. */
export function manifestLines(
  entries: readonly FolderEntry[],
  header: readonly string[],
): string[] {
  return [
    ...header,
    '',
    'SHA-256 | BYTES | PATH',
    ...entries.map(
      (entry) => `${entry.sha256} | ${entry.size} | ${entry.path}`,
    ),
  ];
}
