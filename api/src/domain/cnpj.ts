const CNPJ_LENGTH = 14;
const BASE_LENGTH = 12;
const FIRST_CHAR_CODE = 48; // '0'
const CNPJ_PATTERN = /^[0-9A-Z]{12}[0-9]{2}$/;
const MODULUS = 11;
const MAX_WEIGHT = 9;

/** Digits and letters only, upper case: the canonical form stored in the database. */
export function normalizeCnpj(raw: string): string {
  return raw.replace(/[.\-/\s]/g, '').toUpperCase();
}

/**
 * Check digit over the first `length` characters. Each character is worth its
 * ASCII code minus 48 (so `0-9` stay 0-9 and `A` is 17), weights cycle 2..9
 * from the right: the alphanumeric CNPJ rule that is a superset of the classic one.
 */
function checkDigit(value: string, length: number): number {
  let sum = 0;
  let weight = 2;
  for (let index = length - 1; index >= 0; index -= 1) {
    sum += (value.charCodeAt(index) - FIRST_CHAR_CODE) * weight;
    weight = weight === MAX_WEIGHT ? 2 : weight + 1;
  }
  const remainder = sum % MODULUS;
  return remainder < 2 ? 0 : MODULUS - remainder;
}

/** Validates the alphanumeric CNPJ (in force since July 2026) and the classic numeric one. */
export function isValidCnpj(raw: string): boolean {
  const cnpj = normalizeCnpj(raw);
  if (cnpj.length !== CNPJ_LENGTH || !CNPJ_PATTERN.test(cnpj)) {
    return false;
  }
  if (/^(.)\1+$/.test(cnpj)) {
    return false;
  }
  const first = checkDigit(cnpj, BASE_LENGTH);
  const second = checkDigit(cnpj, BASE_LENGTH + 1);
  return cnpj.endsWith(`${first}${second}`);
}
