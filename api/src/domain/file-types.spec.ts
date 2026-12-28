import {
  canOpenInline,
  contentMatches,
  extensionOf,
  isActiveContent,
  isAllowedExtension,
  mimeOf,
  sanitizeFileName,
} from './file-types';

const bytes = (...values: number[]): Buffer => Buffer.from(values);

describe('file types (spec RN-DOC-01, SEG-11)', () => {
  it('allows only the extensions of each purpose', () => {
    expect(isAllowedExtension('model', 'house.IFC')).toBe(true);
    expect(isAllowedExtension('model', 'house.pdf')).toBe(false);
    expect(isAllowedExtension('receipt', 'proof.png')).toBe(true);
    expect(isAllowedExtension('receipt', 'proof.exe')).toBe(false);
    expect(isAllowedExtension('contract', 'c.pdf')).toBe(true);
    expect(isAllowedExtension('proposal_html', 'p.html')).toBe(true);
    expect(isAllowedExtension('document', 'noextension')).toBe(false);
    expect(isAllowedExtension('request_attachment', 'site.jpg')).toBe(true);
    expect(isAllowedExtension('request_attachment', 'page.html')).toBe(false);
    expect(isAllowedExtension('request_attachment', 'land.kmz')).toBe(true);
    expect(isAllowedExtension('document', 'land.kmz')).toBe(false);
  });

  it('checks the first bytes against the extension', () => {
    expect(contentMatches('a.pdf', Buffer.from('%PDF-1.7\n...'))).toBe(true);
    expect(contentMatches('a.pdf', Buffer.from('MZ binary'))).toBe(false);
    expect(
      contentMatches(
        'a.png',
        bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
      ),
    ).toBe(true);
    expect(contentMatches('a.png', bytes(0xff, 0xd8, 0xff))).toBe(false);
    expect(contentMatches('a.jpg', bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(
      contentMatches(
        'a.webp',
        Buffer.from('RIFF\u0000\u0000\u0000\u0000WEBPVP8 '),
      ),
    ).toBe(true);
    expect(contentMatches('a.zip', bytes(0x50, 0x4b, 0x03, 0x04))).toBe(true);
    expect(contentMatches('a.ifc', Buffer.from('ISO-10303-21;\nHEADER;'))).toBe(
      true,
    );
    expect(contentMatches('a.ifc', Buffer.from('<html>'))).toBe(false);
    expect(contentMatches('a.dwg', Buffer.from('AC1027'))).toBe(true);
    expect(
      contentMatches(
        'a.html',
        Buffer.from(String.fromCharCode(0xfeff) + '  <!doctype html>'),
      ),
    ).toBe(true);
    expect(contentMatches('a.html', bytes(0x00, 0x3c))).toBe(false);
    expect(contentMatches('a.txt', Buffer.from('plain text'))).toBe(true);
    expect(contentMatches('a.txt', bytes(0x41, 0x00, 0x42))).toBe(false);
    expect(contentMatches('a.unknown', Buffer.from('x'))).toBe(false);
  });

  it('takes the MIME type from the extension, never from the upload', () => {
    expect(mimeOf('plan.PDF')).toBe('application/pdf');
    expect(mimeOf('model.ifc')).toBe('application/x-step');
    expect(mimeOf('mystery.bin')).toBe('application/octet-stream');
  });

  it('knows which files carry active content and which open inline', () => {
    for (const name of ['a.html', 'a.HTM', 'a.svg', 'a.xml', 'a.xhtml']) {
      expect(isActiveContent(name)).toBe(true);
    }
    expect(isActiveContent('a.pdf')).toBe(false);
    expect(canOpenInline('a.pdf')).toBe(true);
    expect(canOpenInline('a.ifc')).toBe(false);
    expect(canOpenInline('a.zip')).toBe(false);
  });

  it('reads the extension in lower case', () => {
    expect(extensionOf('A.B.Ifc')).toBe('ifc');
    expect(extensionOf('noext')).toBe('');
  });
});

describe('sanitizeFileName (spec SEG-08, SEG-11)', () => {
  it('drops any path', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('C:\\Users\\a\\plan.pdf')).toBe('plan.pdf');
  });

  it('replaces quotes, tag signs and control characters', () => {
    expect(sanitizeFileName('a"b<c>d`e.pdf')).toBe('a_b_c_d_e.pdf');
    expect(sanitizeFileName('line\nbreak\u0000.pdf')).toBe('line_break_.pdf');
  });

  it('never starts with a dot and never comes out empty', () => {
    expect(sanitizeFileName('.hidden.pdf')).toBe('hidden.pdf');
    expect(sanitizeFileName('   ')).toBe('file');
    expect(sanitizeFileName('')).toBe('file');
  });

  it('keeps the extension when it shortens a long name', () => {
    const name = sanitizeFileName(`${'x'.repeat(400)}.IFC`);
    expect(name.length).toBeLessThanOrEqual(150);
    expect(name.endsWith('.ifc')).toBe(true);
  });

  it('keeps accents and spaces', () => {
    expect(sanitizeFileName('Projeto Arquitetônico  final.pdf')).toBe(
      'Projeto Arquitetônico final.pdf',
    );
  });
});
