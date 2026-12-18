import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { AppConfig } from '@config';
import { TransactionService } from '@database';
import {
  Clock,
  base32Encode,
  isMfaMandatory,
  mfaGraceEnd,
  otpauthUri,
  verifyTotp,
} from '@domain';
import {
  MfaRecoveryCodesResponse,
  MfaSetupResponse,
  MfaStatusResponse,
} from '../dto/mfa.dto';
import { UserEntity } from '../entities/user.entity';
import { MfaCipher } from './mfa-cipher.service';
import { PasswordHasher } from './password-hasher.service';
import { RateLimiter, RateRule } from './rate-limiter.service';
import { SessionService } from './session.service';
import { generateToken, hashToken } from './token';

const SECRET_BYTES = 20;
const RECOVERY_CODE_COUNT = 10;
const RECOVERY_CODE_LENGTH = 10;
const RECOVERY_RANDOM_BYTES = 8;
const CHALLENGE_MINUTES = 5;
const MS_PER_MINUTE = 60_000;
const ATTEMPT_WINDOW_SECONDS = 15 * 60;
const CHALLENGE_ATTEMPTS = 5;
const IP_ATTEMPTS = 30;
const USER_ATTEMPTS = 10;

/** What a sign-in with a right password turns into. */
export type SignInStep = 'challenge' | 'setup_only' | 'normal';

export interface Challenge {
  readonly token: string;
  readonly expiresAt: Date;
}

function normalizeRecoveryCode(text: string): string {
  return text.replace(/[\s-]/g, '').toUpperCase();
}

function recoveryCode(): string {
  const text = base32Encode(randomBytes(RECOVERY_RANDOM_BYTES)).slice(
    0,
    RECOVERY_CODE_LENGTH,
  );
  return `${text.slice(0, 5)}-${text.slice(5)}`;
}

function wrongCode(): DomainError {
  return new DomainError('invalid_mfa_code');
}

/**
 * The second factor (spec SEG-16, D-07): TOTP from an authenticator app, with
 * recovery codes. Mandatory for the Limeira master and managers once their
 * grace period is over; optional for everybody else.
 */
@Injectable()
export class MfaService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly cipher: MfaCipher,
    private readonly hasher: PasswordHasher,
    private readonly limiter: RateLimiter,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
    private readonly clock: Clock,
  ) {}

  async status(user: UserEntity): Promise<MfaStatusResponse> {
    const enabled = await this.isEnabled(this.dataSource.manager, user.id);
    const mandatory = isMfaMandatory(user);
    const graceEnd = mandatory && !enabled ? await this.graceOf(user.id) : null;
    const response = new MfaStatusResponse();
    response.enabled = enabled;
    response.mandatory = mandatory;
    response.graceEndsAt = graceEnd?.toISOString() ?? null;
    response.setupRequired =
      graceEnd !== null && this.clock.now().getTime() >= graceEnd.getTime();
    return response;
  }

  /**
   * What happens after a right password: a challenge when a factor is set up,
   * a session that can only set it up when the grace period is over, or a
   * plain session. The grace period starts at the first sign-in after the
   * rule reaches the person, so nobody is locked out the day it is deployed.
   */
  async stepAfterPassword(
    manager: EntityManager,
    user: UserEntity,
  ): Promise<SignInStep> {
    if (await this.isEnabled(manager, user.id)) {
      return 'challenge';
    }
    if (!isMfaMandatory(user)) {
      return 'normal';
    }
    await manager.query(
      `UPDATE users SET mfa_grace_until = coalesce(mfa_grace_until, $2) WHERE id = $1`,
      [user.id, mfaGraceEnd(this.clock.now(), this.config.mfaGraceDays)],
    );
    const until = await this.graceOf(user.id, manager);
    return until !== null && this.clock.now().getTime() >= until.getTime()
      ? 'setup_only'
      : 'normal';
  }

  async createChallenge(
    manager: EntityManager,
    userId: string,
  ): Promise<Challenge> {
    const token = generateToken();
    const expiresAt = new Date(
      this.clock.now().getTime() + CHALLENGE_MINUTES * MS_PER_MINUTE,
    );
    await manager.query(
      `INSERT INTO mfa_challenges (id, user_id, expires_at) VALUES ($1, $2, $3)`,
      [hashToken(token), userId, expiresAt],
    );
    return { token, expiresAt };
  }

  /** Starts (or restarts) the setup: a new secret, not yet in force until a code proves the app has it. */
  async beginSetup(userId: string): Promise<MfaSetupResponse> {
    const user = await this.load(userId);
    await this.limiter.hitOrThrow(this.userRules(user.id));
    const secret = randomBytes(SECRET_BYTES);
    const encrypted = this.cipher.encrypt(secret);
    await this.transactions.run(async (manager) => {
      if (await this.isEnabled(manager, user.id)) {
        throw new DomainError('conflict', { rule: 'SEG-16' });
      }
      await manager.query(
        `INSERT INTO user_mfa (user_id, secret_enc) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET secret_enc = $2, last_step = 0, created_at = now()`,
        [user.id, encrypted],
      );
    });
    const base32 = base32Encode(secret);
    const response = new MfaSetupResponse();
    response.secret = base32;
    response.otpauthUri = otpauthUri(this.config.mfaIssuer, user.email, base32);
    return response;
  }

  /** The first valid code turns the factor on and hands out the recovery codes. */
  async confirm(
    userId: string,
    code: string,
  ): Promise<MfaRecoveryCodesResponse> {
    const user = await this.load(userId);
    await this.limiter.hitOrThrow(this.userRules(user.id));
    const codes = await this.transactions.run(async (manager) => {
      if (!(await this.checkCode(manager, user.id, code, false))) {
        return null;
      }
      await manager.query(
        `UPDATE user_mfa SET confirmed_at = now() WHERE user_id = $1`,
        [user.id],
      );
      const fresh = await this.replaceRecoveryCodes(manager, user.id);
      await this.audit.record(manager, {
        type: 'mfa.enabled',
        summary: 'Second factor turned on',
        entity: 'user',
        entityId: user.id,
        userId: user.id,
        ...(user.clientId === null ? {} : { clientId: user.clientId }),
      });
      return fresh;
    });
    if (codes === null) {
      await this.recordFailure(user.id);
      throw wrongCode();
    }
    return Object.assign(new MfaRecoveryCodesResponse(), {
      recoveryCodes: codes,
    });
  }

  /** Turns the factor off: only for roles that do not have to have it, and only with the password and a code. */
  async disable(userId: string, password: string, code: string): Promise<void> {
    const user = await this.load(userId);
    if (isMfaMandatory(user)) {
      throw new DomainError('forbidden', { rule: 'SEG-16' });
    }
    await this.limiter.hitOrThrow(this.userRules(user.id));
    const passwordOk =
      user.passwordHash !== null &&
      (await this.hasher.verify(user.passwordHash, password));
    const done = await this.transactions.run(async (manager) => {
      if (
        !passwordOk ||
        !(await this.checkCode(manager, user.id, code, true))
      ) {
        return false;
      }
      await manager.query(`DELETE FROM mfa_recovery_codes WHERE user_id = $1`, [
        user.id,
      ]);
      await manager.query(`DELETE FROM user_mfa WHERE user_id = $1`, [user.id]);
      await this.audit.record(manager, {
        type: 'mfa.disabled',
        summary: 'Second factor turned off',
        entity: 'user',
        entityId: user.id,
        userId: user.id,
        ...(user.clientId === null ? {} : { clientId: user.clientId }),
      });
      return true;
    });
    if (!done) {
      await this.recordFailure(user.id);
      throw wrongCode();
    }
  }

  async regenerateRecoveryCodes(
    userId: string,
    code: string,
  ): Promise<MfaRecoveryCodesResponse> {
    const user = await this.load(userId);
    await this.limiter.hitOrThrow(this.userRules(user.id));
    const codes = await this.transactions.run(async (manager) => {
      if (!(await this.checkCode(manager, user.id, code, true))) {
        return null;
      }
      const fresh = await this.replaceRecoveryCodes(manager, user.id);
      await this.audit.record(manager, {
        type: 'mfa.recovery_regenerated',
        summary: 'Recovery codes replaced',
        entity: 'user',
        entityId: user.id,
        userId: user.id,
      });
      return fresh;
    });
    if (codes === null) {
      await this.recordFailure(user.id);
      throw wrongCode();
    }
    return Object.assign(new MfaRecoveryCodesResponse(), {
      recoveryCodes: codes,
    });
  }

  /**
   * Operator command for a person who lost the device and the recovery codes:
   * removes the factor, ends every session and restarts the grace period, so
   * the person signs in with the password and sets a new one up. The caller is
   * whoever has server access (`docker compose run`), recorded as such.
   */
  async resetByOperator(email: string): Promise<boolean> {
    return this.transactions.run(async (manager) => {
      const user = await manager
        .getRepository(UserEntity)
        .findOne({ where: { email } });
      if (user === null) {
        return false;
      }
      await manager.query(`DELETE FROM mfa_recovery_codes WHERE user_id = $1`, [
        user.id,
      ]);
      await manager.query(`DELETE FROM user_mfa WHERE user_id = $1`, [user.id]);
      await manager.query(
        `UPDATE users SET mfa_grace_until = NULL WHERE id = $1`,
        [user.id],
      );
      await this.sessions.revokeAllOf(manager, user.id);
      await this.audit.record(manager, {
        type: 'mfa.reset',
        summary: 'Second factor removed by an operator',
        entity: 'user',
        entityId: user.id,
        userId: user.id,
        details: { by: 'operator' },
        ...(user.clientId === null ? {} : { clientId: user.clientId }),
      });
      return true;
    });
  }

  /**
   * Spends a challenge with a code or a recovery code and answers whose it is.
   * Five wrong tries burn the challenge; the IP is limited as well.
   */
  async redeem(
    challengeToken: string,
    input: { code?: string; recoveryCode?: string },
    ip: string,
  ): Promise<string> {
    const id = hashToken(challengeToken);
    const rules = this.redeemRules(id, ip);
    if (await this.limiter.isExceeded(rules)) {
      await this.dataSource.query(`DELETE FROM mfa_challenges WHERE id = $1`, [
        id,
      ]);
      throw new DomainError('rate_limited', { rule: 'SEG-06' });
    }
    const rows: { user_id: string }[] = await this.dataSource.query(
      `SELECT user_id FROM mfa_challenges WHERE id = $1 AND expires_at > $2`,
      [id, this.clock.now()],
    );
    const userId = rows[0]?.user_id;
    if (userId === undefined) {
      await this.limiter.record(rules);
      throw new DomainError('gone');
    }
    const outcome = await this.transactions.run(async (manager) => {
      const ok =
        input.code !== undefined
          ? await this.checkCode(manager, userId, input.code, true)
          : input.recoveryCode !== undefined &&
            (await this.useRecoveryCode(manager, userId, input.recoveryCode));
      if (!ok) {
        return 'wrong' as const;
      }
      // A challenge is spent only by a right answer: wrong ones leave it for the next try, up to the limit.
      return (await this.spend(manager, id))
        ? ('ok' as const)
        : ('gone' as const);
    });
    if (outcome === 'gone') {
      throw new DomainError('gone');
    }
    if (outcome === 'wrong') {
      await this.limiter.record(rules);
      await this.recordFailure(userId);
      throw wrongCode();
    }
    await this.limiter.clear(rules[0]);
    return userId;
  }

  private async load(userId: string): Promise<UserEntity> {
    const user = await this.dataSource
      .getRepository(UserEntity)
      .findOne({ where: { id: userId } });
    if (user === null) {
      throw new DomainError('unauthenticated');
    }
    return user;
  }

  private async spend(manager: EntityManager, id: string): Promise<boolean> {
    const rows: { n: number }[] = await manager.query(
      `WITH spent AS (DELETE FROM mfa_challenges WHERE id = $1 AND expires_at > $2 RETURNING 1)
       SELECT count(*)::int AS n FROM spent`,
      [id, this.clock.now()],
    );
    return (rows[0]?.n ?? 0) > 0;
  }

  private redeemRules(id: string, ip: string): [RateRule, RateRule] {
    return [
      {
        bucket: 'mfa:challenge',
        key: id,
        limit: CHALLENGE_ATTEMPTS,
        windowSeconds: ATTEMPT_WINDOW_SECONDS,
      },
      {
        bucket: 'mfa:ip',
        key: ip,
        limit: IP_ATTEMPTS,
        windowSeconds: ATTEMPT_WINDOW_SECONDS,
      },
    ];
  }

  private userRules(userId: string): RateRule[] {
    return [
      {
        bucket: 'mfa:user',
        key: userId,
        limit: USER_ATTEMPTS,
        windowSeconds: ATTEMPT_WINDOW_SECONDS,
      },
    ];
  }

  private async isEnabled(
    manager: EntityManager,
    userId: string,
  ): Promise<boolean> {
    const rows: { one: number }[] = await manager.query(
      `SELECT 1 AS one FROM user_mfa WHERE user_id = $1 AND confirmed_at IS NOT NULL`,
      [userId],
    );
    return rows.length > 0;
  }

  private async graceOf(
    userId: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Date | null> {
    const rows: { mfa_grace_until: Date | null }[] = await manager.query(
      `SELECT mfa_grace_until FROM users WHERE id = $1`,
      [userId],
    );
    return rows[0]?.mfa_grace_until ?? null;
  }

  /**
   * Checks a code against the secret (the confirmed one, or the pending one
   * during setup) and remembers its step, so the same code never works twice.
   */
  private async checkCode(
    manager: EntityManager,
    userId: string,
    code: string,
    confirmed: boolean,
  ): Promise<boolean> {
    const rows: { secret_enc: string; last_step: string }[] =
      await manager.query(
        `SELECT secret_enc, last_step FROM user_mfa
          WHERE user_id = $1 AND (confirmed_at IS NOT NULL) = $2 FOR UPDATE`,
        [userId, confirmed],
      );
    const row = rows[0];
    const secret =
      row === undefined ? null : this.cipher.decrypt(row.secret_enc);
    if (row === undefined || secret === null) {
      return false;
    }
    const step = verifyTotp(
      secret,
      code,
      this.clock.now().getTime(),
      Number(row.last_step),
    );
    if (step === null) {
      return false;
    }
    await manager.query(
      `UPDATE user_mfa SET last_step = $2 WHERE user_id = $1`,
      [userId, step],
    );
    return true;
  }

  private async useRecoveryCode(
    manager: EntityManager,
    userId: string,
    code: string,
  ): Promise<boolean> {
    const rows: { n: number }[] = await manager.query(
      `WITH used AS (
         UPDATE mfa_recovery_codes SET used_at = now()
          WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL RETURNING 1)
       SELECT count(*)::int AS n FROM used`,
      [userId, hashToken(normalizeRecoveryCode(code))],
    );
    if ((rows[0]?.n ?? 0) === 0) {
      return false;
    }
    await this.audit.record(manager, {
      type: 'mfa.recovery_used',
      summary: 'Recovery code used to sign in',
      entity: 'user',
      entityId: userId,
      userId,
    });
    return true;
  }

  private async replaceRecoveryCodes(
    manager: EntityManager,
    userId: string,
  ): Promise<string[]> {
    await manager.query(`DELETE FROM mfa_recovery_codes WHERE user_id = $1`, [
      userId,
    ]);
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, recoveryCode);
    for (const code of codes) {
      await manager.query(
        `INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES ($1, $2)`,
        [userId, hashToken(normalizeRecoveryCode(code))],
      );
    }
    return codes;
  }

  private async recordFailure(userId: string): Promise<void> {
    await this.transactions.run((manager) =>
      this.audit.record(manager, {
        type: 'mfa.failed',
        summary: 'Wrong second-factor code',
        entity: 'user',
        entityId: userId,
        userId,
      }),
    );
  }
}
