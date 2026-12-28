/**
 * What may be uploaded, checked by extension and by the first bytes of the
 * content (spec RN-DOC-01, SEG-11). The browser's `Content-Type` is never
 * trusted: the MIME type served later comes from this table.
 */

export const FILE_PURPOSES = [
  'model',
  'sheet',
  'document',
  'receipt',
  'contract',
  'proposal_html',
  'thumbnail',
  'bcf',
  'request_attachment',
] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

/** How many leading bytes the content check needs. */
export const SNIFF_BYTES = 4096;

interface FileKind {
  readonly mime: string;
  /** The first bytes match what the extension promises. */
  readonly matches: (head: Buffer) => boolean;
  /** Can the browser open it inside the page without running code? */
  readonly inline: boolean;
}

function startsWith(head: Buffer, text: string, offset = 0): boolean {
  return (
    head.subarray(offset, offset + text.length).toString('latin1') === text
  );
}

function startsWithBytes(head: Buffer, bytes: readonly number[]): boolean {
  return bytes.every((byte, index) => head[index] === byte);
}

function isText(head: Buffer): boolean {
  return !head.includes(0);
}

const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

function firstVisible(head: Buffer): string {
  const text = head.toString('utf8');
  const withoutMark = text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text;
  return withoutMark.trimStart().slice(0, 1);
}

const ZIP = (head: Buffer): boolean =>
  startsWithBytes(head, [0x50, 0x4b, 0x03, 0x04]);
const OLE = (head: Buffer): boolean =>
  startsWithBytes(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

const KINDS: Readonly<Record<string, FileKind>> = {
  pdf: {
    mime: 'application/pdf',
    matches: (head) =>
      head.subarray(0, 1024).toString('latin1').includes('%PDF-'),
    inline: true,
  },
  png: {
    mime: 'image/png',
    matches: (head) =>
      startsWithBytes(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    inline: true,
  },
  jpg: {
    mime: 'image/jpeg',
    matches: (head) => startsWithBytes(head, [0xff, 0xd8, 0xff]),
    inline: true,
  },
  jpeg: {
    mime: 'image/jpeg',
    matches: (head) => startsWithBytes(head, [0xff, 0xd8, 0xff]),
    inline: true,
  },
  webp: {
    mime: 'image/webp',
    matches: (head) => startsWith(head, 'RIFF') && startsWith(head, 'WEBP', 8),
    inline: true,
  },
  zip: { mime: 'application/zip', matches: ZIP, inline: false },
  kmz: {
    mime: 'application/vnd.google-earth.kmz',
    matches: ZIP,
    inline: false,
  },
  bcf: { mime: 'application/octet-stream', matches: ZIP, inline: false },
  bcfzip: { mime: 'application/octet-stream', matches: ZIP, inline: false },
  docx: {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    matches: ZIP,
    inline: false,
  },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    matches: ZIP,
    inline: false,
  },
  doc: { mime: 'application/msword', matches: OLE, inline: false },
  xls: { mime: 'application/vnd.ms-excel', matches: OLE, inline: false },
  dwg: {
    mime: 'application/acad',
    matches: (head) => startsWith(head, 'AC1'),
    inline: false,
  },
  dxf: {
    mime: 'image/vnd.dxf',
    matches: (head) =>
      isText(head) && /^\s*0\s*[\r\n]+\s*SECTION/.test(head.toString('latin1')),
    inline: false,
  },
  ifc: {
    mime: 'application/x-step',
    matches: (head) =>
      head.toString('latin1').trimStart().startsWith('ISO-10303-21'),
    inline: false,
  },
  csv: { mime: 'text/csv', matches: isText, inline: false },
  txt: { mime: 'text/plain', matches: isText, inline: true },
  html: {
    mime: 'text/html',
    matches: (head) => isText(head) && firstVisible(head) === '<',
    inline: true,
  },
  htm: {
    mime: 'text/html',
    matches: (head) => isText(head) && firstVisible(head) === '<',
    inline: true,
  },
};

/** Office files, images and drawings: what a project document or a request brings. */
const DOCUMENT_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
  'txt',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'zip',
  'dwg',
  'dxf',
  'ifc',
];

const ALLOWED: Readonly<Record<FilePurpose, readonly string[]>> = {
  model: ['ifc'],
  sheet: ['pdf', 'dwg', 'dxf'],
  document: DOCUMENT_EXTENSIONS,
  // A client may send where the land is, as Google Earth keeps it.
  request_attachment: [...DOCUMENT_EXTENSIONS, 'kmz'],
  receipt: ['pdf', 'png', 'jpg', 'jpeg', 'webp'],
  contract: ['pdf'],
  proposal_html: ['html', 'htm'],
  thumbnail: ['png', 'jpg', 'jpeg', 'webp'],
  bcf: ['bcf', 'bcfzip'],
};

/** Files that can run code in a browser: never served from the portal's own origin (spec RN-DOC-04). */
const ACTIVE_CONTENT = ['html', 'htm', 'xhtml', 'svg', 'xml'];

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

export function isAllowedExtension(
  purpose: FilePurpose,
  name: string,
): boolean {
  return ALLOWED[purpose].includes(extensionOf(name));
}

/** The MIME type the server will send for this name; never taken from the upload. */
export function mimeOf(name: string): string {
  return KINDS[extensionOf(name)]?.mime ?? 'application/octet-stream';
}

export function isActiveContent(name: string): boolean {
  return ACTIVE_CONTENT.includes(extensionOf(name));
}

/** Types a browser may show inline (`?ver=1`); everything else is always a download. */
export function canOpenInline(name: string): boolean {
  return KINDS[extensionOf(name)]?.inline ?? false;
}

/** The first bytes agree with the extension (spec SEG-11). */
export function contentMatches(name: string, head: Buffer): boolean {
  return KINDS[extensionOf(name)]?.matches(head) ?? false;
}

const MAX_NAME_LENGTH = 150;
const UNSAFE_CHARACTERS = '"<>`|?*:';
const LAST_CONTROL_CHARACTER = 0x1f;
const DELETE_CHARACTER = 0x7f;

function replaceUnsafe(character: string): string {
  const code = character.charCodeAt(0);
  const control = code <= LAST_CONTROL_CHARACTER || code === DELETE_CHARACTER;
  return control || UNSAFE_CHARACTERS.includes(character) ? '_' : character;
}
const FALLBACK_NAME = 'file';

/**
 * A safe display and storage name: no path, no control characters, no quotes
 * or tag signs (spec SEG-08, SEG-11), bounded length, extension in lower case.
 */
export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = Array.from(base, replaceUnsafe)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  if (cleaned === '') {
    return FALLBACK_NAME;
  }
  const extension = extensionOf(cleaned);
  const stem =
    extension === '' ? cleaned : cleaned.slice(0, -(extension.length + 1));
  const room = MAX_NAME_LENGTH - (extension === '' ? 0 : extension.length + 1);
  const shortStem = stem.slice(0, Math.max(room, 1));
  return extension === '' ? shortStem : `${shortStem}.${extension}`;
}
