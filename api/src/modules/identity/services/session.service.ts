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

interface ActorRow {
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
  ): Promise<IssuedSession> {
    const token = generateToken();
    const expiresAt = new Date(
      this.clock.now().getTime() + this.config.sessionTtlMs,
    );
    await manager.query(
      `INSERT INTO sessions (id, user_id, expires_at, ip, user_agent)
       VALUES ($1, $2, $3, $4::inet, $5)`,
      [hashToken(token), userId, expiresAt, ip ?? null, userAgent ?? null],
    );
    return { token, expiresAt };
  }

  /** The person behind a cookie token, or `undefined` when it is unknown, expired, or their access was removed. */
  async resolve(token: string): Promise<Actor | undefined> {
    const rows: ActorRow[] = await this.dataSource.query(
      `SELECT u.id, u.side, u.client_id, u.role, u.can_add_people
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
          id: row.id,
          side: row.side,
          clientId: row.client_id,
          role: row.role,
          canAddPeople: row.can_add_people,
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
