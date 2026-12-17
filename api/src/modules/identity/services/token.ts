import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32; // 256 bits (spec SEG-02)

/** An unguessable token for a session cookie or an invitation link. */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** Only this hash is stored: a database leak must not reveal usable tokens (spec SEG-02). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
