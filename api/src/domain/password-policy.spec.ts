import { isAcceptablePassword } from './password-policy';

describe('isAcceptablePassword', () => {
  it.each(['abcdefghi1', 'Senha-Forte-2026', 'ação12345678'])(
    'accepts %s',
    (password) => {
      expect(isAcceptablePassword(password)).toBe(true);
    },
  );

  it.each([
    ['too short', 'abc12345'],
    ['no digit', 'abcdefghijkl'],
    ['no letter', '1234567890123'],
    ['empty', ''],
  ])('rejects a password that is %s', (_label, password) => {
    expect(isAcceptablePassword(password)).toBe(false);
  });

  it('rejects absurdly long passwords (hashing cost abuse)', () => {
    expect(isAcceptablePassword(`a1${'x'.repeat(200)}`)).toBe(false);
  });
});
