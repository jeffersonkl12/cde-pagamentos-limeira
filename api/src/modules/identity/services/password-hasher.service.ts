import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import type { HashOptions } from 'argon2';

// OWASP minimum for argon2id (19 MiB, 2 passes, 1 lane); revisit with the production CPU budget (spec SEG-01).
const OPTIONS: HashOptions = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

const DUMMY_PASSWORD_BYTES = 16;

@Injectable()
export class PasswordHasher {
  private dummyHash: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return argon2.hash(password, OPTIONS);
  }

  /** Constant-time comparison; a malformed stored hash counts as a mismatch. */
  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  /**
   * Spends the same CPU as a real check, for logins that name no usable
   * account, so response time does not reveal which e-mails exist (spec SEG-06).
   */
  async spendVerificationTime(password: string): Promise<void> {
    this.dummyHash ??= this.hash(
      randomBytes(DUMMY_PASSWORD_BYTES).toString('hex'),
    );
    await this.verify(await this.dummyHash, password);
  }
}
