import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Time-based one-time passwords (RFC 6238 over RFC 4226), the second factor of
 * spec SEG-16. Pure functions: the clock and the randomness come from the caller.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BITS_PER_CHARACTER = 5;
const BITS_PER_BYTE = 8;

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** Steps accepted before and after the current one, for clocks that are a little off. */
export const TOTP_WINDOW_STEPS = 1;
const MS_PER_SECOND = 1000;
const COUNTER_BYTES = 8;
const LOW_NIBBLE = 0x0f;
const SIGN_MASK = 0x7fffffff;

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << BITS_PER_BYTE) | byte;
    bits += BITS_PER_BYTE;
    while (bits >= BITS_PER_CHARACTER) {
      output += BASE32_ALPHABET.charAt(
        (value >>> (bits - BITS_PER_CHARACTER)) & 0x1f,
      );
      bits -= BITS_PER_CHARACTER;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) {
    output += BASE32_ALPHABET.charAt(
      (value << (BITS_PER_CHARACTER - bits)) & 0x1f,
    );
  }
  return output;
}

/** The bytes of a base32 text, or `null` when it holds anything outside the alphabet. */
export function base32Decode(text: string): Buffer | null {
  const clean = text.replace(/[\s=-]/g, '').toUpperCase();
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const character of clean) {
    const index = BASE32_ALPHABET.indexOf(character);
    if (index < 0) {
      return null;
    }
    value = (value << BITS_PER_CHARACTER) | index;
    bits += BITS_PER_CHARACTER;
    if (bits >= BITS_PER_BYTE) {
      bytes.push((value >>> (bits - BITS_PER_BYTE)) & 0xff);
      bits -= BITS_PER_BYTE;
    }
    value &= (1 << bits) - 1;
  }
  return Buffer.from(bytes);
}

/** HOTP (RFC 4226) with HMAC-SHA1, truncated to `digits` digits. */
export function hotp(
  secret: Uint8Array,
  counter: number,
  digits: number = TOTP_DIGITS,
): string {
  const message = Buffer.alloc(COUNTER_BYTES);
  message.writeBigUInt64BE(BigInt(counter));
  const hash = createHmac('sha1', secret).update(message).digest();
  const offset = (hash[hash.length - 1] ?? 0) & LOW_NIBBLE;
  const code =
    (((hash[offset] ?? 0) << 24) |
      ((hash[offset + 1] ?? 0) << 16) |
      ((hash[offset + 2] ?? 0) << 8) |
      (hash[offset + 3] ?? 0)) &
    SIGN_MASK;
  return String(code % 10 ** digits).padStart(digits, '0');
}

/** The time step (counter) a moment falls in. */
export function totpStep(nowMs: number): number {
  return Math.floor(nowMs / MS_PER_SECOND / TOTP_PERIOD_SECONDS);
}

export function totp(
  secret: Uint8Array,
  nowMs: number,
  digits: number = TOTP_DIGITS,
): string {
  return hotp(secret, totpStep(nowMs), digits);
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * The step a code belongs to, or `null` when it matches none of the accepted
 * ones. A step at or before `lastUsedStep` is refused: a code works once, so
 * one that was seen (shoulder surfing, a phished page) cannot be replayed.
 */
export function verifyTotp(
  secret: Uint8Array,
  code: string,
  nowMs: number,
  lastUsedStep: number,
): number | null {
  if (!/^\d{6}$/.test(code)) {
    return null;
  }
  const current = totpStep(nowMs);
  let found: number | null = null;
  // Every step is compared, so the time taken does not tell which one matched.
  for (let delta = -TOTP_WINDOW_STEPS; delta <= TOTP_WINDOW_STEPS; delta += 1) {
    const step = current + delta;
    if (sameText(hotp(secret, step), code) && step > lastUsedStep) {
      found = step;
    }
  }
  return found;
}

/** The `otpauth://` link authenticator apps read from a QR code. */
export function otpauthUri(
  issuer: string,
  account: string,
  secretBase32: string,
): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const query = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

/** Who must use a second factor: the Limeira master and managers (spec SEG-16, D-07). */
export function isMfaMandatory(person: {
  readonly side: string;
  readonly role: string;
}): boolean {
  return (
    person.side === 'limeira' &&
    (person.role === 'master' || person.role === 'manager')
  );
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The end of the grace period that starts when the rule first reaches a person. */
export function mfaGraceEnd(start: Date, graceDays: number): Date {
  return new Date(start.getTime() + graceDays * MS_PER_DAY);
}
