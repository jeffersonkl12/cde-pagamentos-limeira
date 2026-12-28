import {
  briefingCode,
  clientRequestCode,
  isDocumentCode,
  limeiraDocumentCode,
  parseSheetFileName,
  sheetRevisionCode,
} from './document-codes';

describe('document codes (spec RN-DOC-05)', () => {
  it('builds the briefing code and recognises it', () => {
    expect(briefingCode('1234')).toBe('1234-LIM-XX-XX-BR-CRD-0001');
    expect(briefingCode('1234')).toHaveLength(26);
    expect(isDocumentCode(briefingCode('1234'), '1234')).toBe(true);
  });

  it('refuses codes of another project or with the wrong shape', () => {
    expect(isDocumentCode('1234-LIM-XX-XX-BR-CRD-0001', '9999')).toBe(false);
    expect(isDocumentCode('1234-LIM-XX-XX-BR-CRD-1', '1234')).toBe(false);
    expect(isDocumentCode('1234-lim-XX-XX-BR-CRD-0001', '1234')).toBe(false);
  });

  it('numbers the documents of Limeira and the requests of the client', () => {
    expect(limeiraDocumentCode('1234', 7)).toBe('1234-LIM-XX-XX-DC-GEN-0007');
    expect(isDocumentCode(limeiraDocumentCode('1234', 7), '1234')).toBe(true);
    expect(clientRequestCode(3)).toBe('REQ-03');
  });

  it('reads the standard name of a sheet', () => {
    expect(parseSheetFileName('1234-LIM-XX-01-DR-EST-0005_P02.pdf')).toEqual({
      projectId: '1234',
      discipline: 'EST',
      revision: 'P02',
    });
  });

  it('names a set for analysis P and a released one C with the approved number', () => {
    expect(sheetRevisionCode(2, false)).toBe('P02');
    expect(sheetRevisionCode(3, true)).toBe('C02');
  });

  it('rejects names outside the standard', () => {
    expect(parseSheetFileName('plan.pdf')).toBeNull();
    expect(parseSheetFileName('1234-LIM-XX-01-DR-EST-0005_P02.dwg')).toBeNull();
    expect(parseSheetFileName('1234-LIM-XX-01-DR-EST-5_P02.pdf')).toBeNull();
    expect(parseSheetFileName('1234-LIM-XX-01-DR-EST-0005_P2.pdf')).toBeNull();
  });
});
