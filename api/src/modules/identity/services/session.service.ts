import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { DataSource } from 'typeorm';
import { AppConfig } from '@config';
import { Actor, Clock, Role, Side } from '@domain';
import { generateToken, hashToken } from './token';

export interface IssuedSession {
  /** The secret for the cookie. Never store or log it. */
  readonly token: string;
  readonly expiresAt: Date;
}

/** The person behind a session and whether the session may only set the second factor up (spec SEG-16). */
export interface ResolvedSession {
  readonly actor: Actor;
  readonly setupOnly: boolean;
}

interface ActorRow {
  setup_only: boolean;
  id: string;
  side: Side;
  client_id: string | null;
  role: Role;
  can_add_people: boolean;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly config: AppConfig,
    private readonly clock: Clock,
  ) {}

  async create(
    manager: EntityManager,
    userId: string,
    ip: string | undefined,
    userAgent: string | undefined,
    setupOnly = false,
  ): Promise<IssuedSession> {
    const token = generateToken();
    const expiresAt = new Date(
      this.clock.now().getTime() + this.config.sessionTtlMs,
    );
    await manager.query(
      `INSERT INTO sessions (id, user_id, expires_at, ip, user_agent, setup_only)
       VALUES ($1, $2, $3, $4::inet, $5, $6)`,
      [
        hashToken(token),
        userId,
        expiresAt,
        ip ?? null,
        userAgent ?? null,
        setupOnly,
      ],
    );
    return { token, expiresAt };
  }

  /** A session that has proven the second factor stops being setup-only. */
  async completeSetup(token: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE sessions SET setup_only = false WHERE id = $1`,
      [hashToken(token)],
    );
  }

  /** The person behind a cookie token, or `undefined` when it is unknown, expired, or their access was removed. */
  async resolve(token: string): Promise<ResolvedSession | undefined> {
    const rows: ActorRow[] = await this.dataSource.query(
      `SELECT u.id, u.side, u.client_id, u.role, u.can_add_people, s.setup_only
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN clients c ON c.id = u.client_id
        WHERE s.id = $1 AND s.expires_at > $2 AND u.active AND (c.id IS NULL OR c.active)`,
      [hashToken(token), this.clock.now()],
    );
    const row = rows[0];
    return row === undefined
      ? undefined
      : {
          setupOnly: row.setup_only,
          actor: {
            id: row.id,
            side: row.side,
            clientId: row.client_id,
            role: row.role,
            canAddPeople: row.can_add_people,
          },
        };
  }

  async revoke(token: string): Promise<void> {
    await this.dataSource.query(`DELETE FROM sessions WHERE id = $1`, [
      hashToken(token),
    ]);
  }

  /** Ends every session of a person: password change or reset, deactivation (spec SEG-02, RF-ACE-06). */
  async revokeAllOf(manager: EntityManager, userId: string): Promise<void> {
    await manager.query(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
  }
}
