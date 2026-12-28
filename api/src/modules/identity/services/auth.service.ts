import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { Clock, normalizeEmail } from '@domain';
import { TransactionService } from '@database';
import { MeClient, MeResponse } from '../dto/me-response.dto';
import { UserEntity } from '../entities/user.entity';
import { InvitationService } from './invitation.service';
import { PasswordHasher } from './password-hasher.service';
import { RateLimiter, RateRule } from './rate-limiter.service';
import { Challenge, MfaService } from './mfa.service';
import { IssuedSession, SessionService } from './session.service';
import { hashToken } from './token';

export interface RequestMeta {
  readonly ip: string | undefined;
  readonly userAgent: string | undefined;
}

export interface SignedIn {
  readonly session: IssuedSession;
  readonly me: MeResponse;
}

/** A right password for a person with a second factor: no session yet, only a challenge to answer. */
export interface PendingMfa {
  readonly challenge: Challenge;
}

export type SignInResult = SignedIn | PendingMfa;

const LOGIN_WINDOW_SECONDS = 15 * 60;
const FORGOT_WINDOW_SECONDS = 60 * 60;
const PASSWORD_WINDOW_SECONDS = 60 * 60;
/** Failed logins allowed per (e-mail, IP) pair, per IP and per e-mail in the window (spec RF-ACE-03, SEG-06). */
const LOGIN_PAIR_LIMIT = 5;
/**
 * Progressive block (spec SEG-06): the more a pair keeps failing, the longer it
 * stays out. Five failures cost 15 minutes, ten cost an hour, twenty cost a day.
 */
const LOGIN_PAIR_HOUR_LIMIT = 10;
const LOGIN_PAIR_HOUR_WINDOW_SECONDS = 60 * 60;
const LOGIN_PAIR_DAY_LIMIT = 20;
const LOGIN_PAIR_DAY_WINDOW_SECONDS = 24 * 60 * 60;
const LOGIN_IP_LIMIT = 20;
/** High on purpose: a low per-e-mail cap would let anyone lock a colleague out (spec G-17). */
const LOGIN_EMAIL_LIMIT = 40;
const FORGOT_LIMIT = 5;
const PASSWORD_ATTEMPT_LIMIT = 20;
/** The "forgot password" answer takes at least this long whether or not the e-mail exists (spec SEG-06). */
const FORGOT_MIN_DURATION_MS = 400;
const USER_AGENT_MAX_LENGTH = 300;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function truncated(userAgent: string | undefined): string | undefined {
  return userAgent?.slice(0, USER_AGENT_MAX_LENGTH);
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly sessions: SessionService,
    private readonly invitations: InvitationService,
    private readonly mfa: MfaService,
    private readonly hasher: PasswordHasher,
    private readonly limiter: RateLimiter,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async login(
    email: string,
    password: string,
    meta: RequestMeta,
  ): Promise<SignInResult> {
    const address = normalizeEmail(email);
    const ip = meta.ip ?? 'unknown';
    const rules = this.loginRules(address, ip);
    if (await this.limiter.isExceeded(rules)) {
      throw new DomainError('rate_limited', { rule: 'SEG-06' });
    }

    const user = await this.users.findOne({ where: { email: address } });
    const usable = user !== null && (await this.isUsable(user));
    const valid =
      usable && user.passwordHash !== null
        ? await this.hasher.verify(user.passwordHash, password)
        : await this.failAfterSpendingTime(password);
    if (!valid || user === null) {
      await this.limiter.record(rules);
      await this.recordFailedLogin(user?.id);
      throw new DomainError('invalid_credentials');
    }

    for (const rule of this.pairRules(address, ip)) {
      await this.limiter.clear(rule);
    }
    return this.transactions.run(async (manager) => {
      const result = await this.startSignIn(manager, user, meta);
      if ('session' in result) {
        await this.recordSignIn(manager, user);
      }
      return result;
    });
  }

  /** Second step of a sign-in: a challenge and a code (or recovery code) give the session (spec SEG-16). */
  async completeMfa(
    challenge: string,
    input: { code?: string; recoveryCode?: string },
    meta: RequestMeta,
  ): Promise<SignedIn> {
    if (input.code === undefined && input.recoveryCode === undefined) {
      throw new DomainError('validation_failed', {
        details: { fields: [{ field: 'code', rules: ['required'] }] },
      });
    }
    const userId = await this.mfa.redeem(
      challenge,
      input,
      meta.ip ?? 'unknown',
    );
    return this.transactions.run(async (manager) => {
      const user = await manager.getRepository(UserEntity).findOne({
        where: { id: userId },
      });
      if (user === null || !(await this.isUsable(user))) {
        throw new DomainError('gone');
      }
      const session = await this.sessions.create(
        manager,
        user.id,
        meta.ip,
        truncated(meta.userAgent),
        false,
      );
      await this.recordSignIn(manager, user);
      return { session, me: await this.meOf(user) };
    });
  }

  async logout(token: string): Promise<void> {
    await this.sessions.revoke(token);
  }

  async me(userId: string): Promise<MeResponse> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (user === null) {
      throw new DomainError('unauthenticated');
    }
    return this.meOf(user);
  }

  /** Creates or resets a password from an invitation link and signs the person in (spec RF-ACE-02, SEG-02). */
  async setPassword(
    token: string,
    password: string,
    meta: RequestMeta,
  ): Promise<SignInResult> {
    await this.limiter.hitOrThrow([
      {
        bucket: 'password:ip',
        key: meta.ip ?? 'unknown',
        limit: PASSWORD_ATTEMPT_LIMIT,
        windowSeconds: PASSWORD_WINDOW_SECONDS,
      },
    ]);
    const passwordHash = await this.hasher.hash(password);

    return this.transactions.run(async (manager) => {
      const user = await manager
        .getRepository(UserEntity)
        .createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.invitationHash = :hash', { hash: hashToken(token) })
        .andWhere('user.invitationExpiresAt > :now', { now: this.clock.now() })
        .andWhere('user.active = true')
        .getOne();
      if (user === null || !(await this.isUsable(user))) {
        throw new DomainError('gone');
      }
      const isFirstPassword = user.passwordHash === null;
      user.passwordHash = passwordHash;
      user.invitationHash = null;
      user.invitationExpiresAt = null;
      await manager.save(user);

      // A new password invalidates every other session (spec SEG-02).
      await this.sessions.revokeAllOf(manager, user.id);
      await this.audit.record(manager, {
        type: isFirstPassword ? 'password.created' : 'password.reset',
        summary: isFirstPassword
          ? 'Password created from invitation'
          : 'Password reset from invitation',
        entity: 'user',
        entityId: user.id,
        userId: user.id,
        ...(user.clientId === null ? {} : { clientId: user.clientId }),
      });
      // A reset link must not be a way around the second factor: with one set up, the link leads to the challenge.
      const result = await this.startSignIn(manager, user, meta);
      if ('session' in result) {
        await manager.update(UserEntity, user.id, {
          lastLoginAt: this.clock.now(),
        });
      }
      return result;
    });
  }

  /**
   * Starts a password reset. Always succeeds from the caller's point of view,
   * and always takes about the same time, so it cannot be used to discover
   * which e-mails have an account (spec SEG-06).
   */
  async forgotPassword(email: string, meta: RequestMeta): Promise<void> {
    const startedAt = Date.now();
    const address = normalizeEmail(email);
    await this.limiter.hitOrThrow([
      {
        bucket: 'forgot:email',
        key: address,
        limit: FORGOT_LIMIT,
        windowSeconds: FORGOT_WINDOW_SECONDS,
      },
      {
        bucket: 'forgot:ip',
        key: meta.ip ?? 'unknown',
        limit: FORGOT_LIMIT,
        windowSeconds: FORGOT_WINDOW_SECONDS,
      },
    ]);

    const user = await this.users.findOne({ where: { email: address } });
    if (user !== null && user.active && (await this.isUsable(user))) {
      await this.transactions.run(async (manager) => {
        await this.invitations.issue(manager, user);
        await this.audit.record(manager, {
          type: 'password.requested',
          summary: 'Password reset requested',
          entity: 'user',
          entityId: user.id,
          userId: user.id,
          ...(user.clientId === null ? {} : { clientId: user.clientId }),
        });
      });
    }

    const remaining = FORGOT_MIN_DURATION_MS - (Date.now() - startedAt);
    if (remaining > 0) {
      await sleep(remaining);
    }
  }

  /** A session, a challenge to answer first, or a session that can only set the second factor up. */
  private async startSignIn(
    manager: EntityManager,
    user: UserEntity,
    meta: RequestMeta,
  ): Promise<SignInResult> {
    const step = await this.mfa.stepAfterPassword(manager, user);
    if (step === 'challenge') {
      return { challenge: await this.mfa.createChallenge(manager, user.id) };
    }
    const session = await this.sessions.create(
      manager,
      user.id,
      meta.ip,
      truncated(meta.userAgent),
      step === 'setup_only',
    );
    return { session, me: await this.meOf(user) };
  }

  private async recordSignIn(
    manager: EntityManager,
    user: UserEntity,
  ): Promise<void> {
    await manager.update(UserEntity, user.id, {
      lastLoginAt: this.clock.now(),
    });
    await this.audit.record(manager, {
      type: 'login',
      summary: 'Signed in',
      entity: 'user',
      entityId: user.id,
      userId: user.id,
      ...(user.clientId === null ? {} : { clientId: user.clientId }),
    });
  }

  /** The limits of one (e-mail, address) pair, shortest window first. A right password wipes them all. */
  private pairRules(address: string, ip: string): RateRule[] {
    const key = `${address}|${ip}`;
    return [
      {
        bucket: 'login:pair',
        key,
        limit: LOGIN_PAIR_LIMIT,
        windowSeconds: LOGIN_WINDOW_SECONDS,
      },
      {
        bucket: 'login:pair:hour',
        key,
        limit: LOGIN_PAIR_HOUR_LIMIT,
        windowSeconds: LOGIN_PAIR_HOUR_WINDOW_SECONDS,
      },
      {
        bucket: 'login:pair:day',
        key,
        limit: LOGIN_PAIR_DAY_LIMIT,
        windowSeconds: LOGIN_PAIR_DAY_WINDOW_SECONDS,
      },
    ];
  }

  private loginRules(address: string, ip: string): RateRule[] {
    return [
      ...this.pairRules(address, ip),
      {
        bucket: 'login:ip',
        key: ip,
        limit: LOGIN_IP_LIMIT,
        windowSeconds: LOGIN_WINDOW_SECONDS,
      },
      {
        bucket: 'login:email',
        key: address,
        limit: LOGIN_EMAIL_LIMIT,
        windowSeconds: LOGIN_WINDOW_SECONDS,
      },
    ];
  }

  private async failAfterSpendingTime(password: string): Promise<false> {
    await this.hasher.spendVerificationTime(password);
    return false;
  }

  private async recordFailedLogin(userId: string | undefined): Promise<void> {
    await this.transactions.run((manager) =>
      this.audit.record(manager, {
        type: 'login.failed',
        summary: 'Failed sign-in attempt',
        ...(userId === undefined
          ? {}
          : { userId, entity: 'user', entityId: userId }),
      }),
    );
  }

  /** A person can sign in only while they, and the client company they belong to, are active. */
  private async isUsable(user: UserEntity): Promise<boolean> {
    if (!user.active) {
      return false;
    }
    if (user.clientId === null) {
      return true;
    }
    const rows: { active: boolean }[] = await this.dataSource.query(
      `SELECT active FROM clients WHERE id = $1`,
      [user.clientId],
    );
    return rows[0]?.active === true;
  }

  private async meOf(user: UserEntity): Promise<MeResponse> {
    let client: MeClient | null = null;
    if (user.clientId !== null) {
      const rows: { id: string; trade_name: string; email_domain: string }[] =
        await this.dataSource.query(
          `SELECT id, trade_name, email_domain FROM clients WHERE id = $1`,
          [user.clientId],
        );
      const row = rows[0];
      client =
        row === undefined
          ? null
          : Object.assign(new MeClient(), {
              id: row.id,
              tradeName: row.trade_name,
              emailDomain: row.email_domain,
            });
    }
    return MeResponse.from(user, client, await this.mfa.status(user));
  }
}
