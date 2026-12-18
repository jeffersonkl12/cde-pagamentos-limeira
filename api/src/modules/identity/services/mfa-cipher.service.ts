import { Injectable } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { AppConfig } from '@config';

const IV_BYTES = 12;
const VERSION = 'v1';
const PART_COUNT = 4;

/**
 * Encrypts the second-factor secrets before they reach the database (spec
 * SEG-10, SEG-16): a copy of the database alone does not give out the codes.
 * AES-256-GCM; the stored text is `v1.<iv>.<tag>.<data>`, all base64url.
 */
@Injectable()
export class MfaCipher {
  private readonly key: Buffer;

  constructor(config: AppConfig) {
    // Production refuses to start without MFA_KEY; the fixed key exists only so development and tests need no setup.
    this.key =
      config.mfaKey ??
      createHash('sha256').update('cde-development-mfa-key').digest();
  }

  encrypt(plain: Uint8Array): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(plain), cipher.final()]);
    return [
      VERSION,
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      data.toString('base64url'),
    ].join('.');
  }

  /** The secret, or `null` when the text was changed or made with another key. */
  decrypt(text: string): Buffer | null {
    const parts = text.split('.');
    const [version, iv, tag, data] = parts;
    if (
      parts.length !== PART_COUNT ||
      version !== VERSION ||
      iv === undefined ||
      tag === undefined ||
      data === undefined
    ) {
      return null;
    }
    try {
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.key,
        Buffer.from(iv, 'base64url'),
      );
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([
        decipher.update(Buffer.from(data, 'base64url')),
        decipher.final(),
      ]);
    } catch {
      return null;
    }
  }
}
