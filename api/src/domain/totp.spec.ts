import {
  base32Decode,
  base32Encode,
  hotp,
  isMfaMandatory,
  mfaGraceEnd,
  otpauthUri,
  totp,
  totpStep,
  verifyTotp,
} from './totp';

/** RFC 6238, appendix B: the SHA-1 secret is the ASCII text "12345678901234567890". */
const RFC_SECRET = Buffer.from('12345678901234567890');

describe('base32 (RFC 4648)', () => {
  it.each([
    ['', ''],
    ['f', 'MY'],
    ['fo', 'MZXQ'],
    ['foo', 'MZXW6'],
    ['foob', 'MZXW6YQ'],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI'],
  ])('encodes %p as %p and back', (text, encoded) => {
    expect(base32Encode(Buffer.from(text))).toBe(encoded);
    expect(base32Decode(encoded)?.toString()).toBe(text);
  });

  it('ignores case, spaces, dashes and padding, and refuses other characters', () => {
    expect(base32Decode('mzxw 6ytb-oi======')?.toString()).toBe('foobar');
    expect(base32Decode('MZXW1')).toBeNull();
  });
});

describe('HOTP and TOTP (RFC 4226, RFC 6238)', () => {
  it('matches the RFC 4226 test values', () => {
    const expected = [
      '755224',
      '287082',
      '359152',
      '969429',
      '338314',
      '254676',
      '287922',
      '162583',
      '399871',
      '520489',
    ];

    expect(expected.map((_code, counter) => hotp(RFC_SECRET, counter))).toEqual(
      expected,
    );
  });

  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ])('matches the RFC 6238 test value at %p seconds', (seconds, code) => {
    expect(totp(RFC_SECRET, seconds * 1000, 8)).toBe(code);
  });

  it('uses 6 digits by default', () => {
    expect(totp(RFC_SECRET, 59_000)).toBe('287082');
  });
});

describe('verifyTotp', () => {
  const now = 1_700_000_000_000;
  const step = totpStep(now);

  it('accepts the current code and the neighbours, and says which step it was', () => {
    expect(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, step), now, 0)).toBe(step);
    expect(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, step - 1), now, 0)).toBe(
      step - 1,
    );
    expect(verifyTotp(RFC_SECRET, hotp(RFC_SECRET, step + 1), now, 0)).toBe(
      step + 1,
    );
  });

  it('refuses codes outside the window, wrong codes and anything that is not 6 digits', () => {
    expect(
      verifyTotp(RFC_SECRET, hotp(RFC_SECRET, step + 2), now, 0),
    ).toBeNull();
    expect(
      verifyTotp(RFC_SECRET, hotp(RFC_SECRET, step - 2), now, 0),
    ).toBeNull();
    for (const code of ['', '12345', '1234567', 'abcdef', ' 123456']) {
      expect(verifyTotp(RFC_SECRET, code, now, 0)).toBeNull();
    }
  });

  it('refuses a code whose step was already used, so a code works once', () => {
    const code = hotp(RFC_SECRET, step);

    expect(verifyTotp(RFC_SECRET, code, now, step)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code, now, step - 1)).toBe(step);
  });
});

describe('otpauthUri', () => {
  it('builds the link authenticator apps read', () => {
    const uri = new URL(
      otpauthUri('CDE Limeira', 'ana@limeira.eng.br', 'JBSWY3DP'),
    );

    expect(uri.protocol).toBe('otpauth:');
    expect(uri.host).toBe('totp');
    expect(decodeURIComponent(uri.pathname)).toBe(
      '/CDE Limeira:ana@limeira.eng.br',
    );
    expect(uri.searchParams.get('secret')).toBe('JBSWY3DP');
    expect(uri.searchParams.get('issuer')).toBe('CDE Limeira');
    expect(uri.searchParams.get('digits')).toBe('6');
    expect(uri.searchParams.get('period')).toBe('30');
  });
});

describe('who must use MFA (SEG-16, D-07)', () => {
  it('is the Limeira master and managers only', () => {
    expect(isMfaMandatory({ side: 'limeira', role: 'master' })).toBe(true);
    expect(isMfaMandatory({ side: 'limeira', role: 'manager' })).toBe(true);
    expect(isMfaMandatory({ side: 'limeira', role: 'staff' })).toBe(false);
    expect(isMfaMandatory({ side: 'client', role: 'master' })).toBe(false);
  });

  it('gives a grace period counted in days', () => {
    expect(mfaGraceEnd(new Date('2026-01-01T12:00:00Z'), 7).toISOString()).toBe(
      '2026-01-08T12:00:00.000Z',
    );
  });
});
