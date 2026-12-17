import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { DomainError, decodeCursor, toPage } from '@common';
import type { JsonValue, Page } from '@common';
import type { Actor } from '@domain';
import { NoticesQuery } from '../dto/notice-query.dto';
import { NoticeResponse } from '../dto/notice-response.dto';

export interface NewNotice {
  readonly side: 'client' | 'limeira';
  /** Required for the client side, absent for Limeira's. */
  readonly clientId?: string;
  readonly projectId?: string;
  readonly event: string;
  readonly params?: { readonly [key: string]: JsonValue };
  /** Roles that see it, on the notice's side. */
  readonly roles?: readonly string[];
  /** One person who sees it besides the roles. */
  readonly userId?: string;
}

interface NoticeRow {
  id: string;
  event: string;
  project_id: string | null;
  params: { [key: string]: JsonValue };
  created_at: Date;
  read: boolean;
}

/**
 * The bell of the portal (spec 9.5): company notices addressed by profile
 * (role) or to one person, and which of them each person has read. The front
 * derives everything else from the state of the project.
 */
@Injectable()
export class NoticesService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Writes a notice inside the transaction of the command that caused it. */
  async publish(manager: EntityManager, notice: NewNotice): Promise<void> {
    await manager.query(
      `INSERT INTO notices (side, client_id, project_id, event, params, roles, user_id)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::text[], $7)`,
      [
        notice.side,
        notice.clientId ?? null,
        notice.projectId ?? null,
        notice.event,
        JSON.stringify(notice.params ?? {}),
        notice.roles ?? [],
        notice.userId ?? null,
      ],
    );
  }

  async list(actor: Actor, query: NoticesQuery): Promise<Page<NoticeResponse>> {
    const after = decodeCursor(query.cursor);
    const rows: NoticeRow[] = await this.dataSource.query(
      `SELECT n.id, n.event, n.project_id, n.params, n.created_at,
              EXISTS (SELECT 1 FROM notices_read r WHERE r.notice_id = n.id AND r.user_id = $1) AS read
         FROM notices n
        WHERE ${VISIBLE}
          AND ($5::bigint IS NULL OR n.id < $5)
          AND ($6::boolean IS NOT TRUE OR NOT EXISTS
                (SELECT 1 FROM notices_read r WHERE r.notice_id = n.id AND r.user_id = $1))
        ORDER BY n.id DESC LIMIT $7`,
      [
        actor.id,
        actor.side,
        actor.clientId,
        actor.role,
        after?.id ?? null,
        query.unread === 'true',
        query.limit + 1,
      ],
    );
    const page = toPage(rows, query.limit, (row) => ({
      sortKey: row.id,
      id: row.id,
    }));
    return { ...page, items: page.items.map((row) => this.present(row)) };
  }

  async unreadCount(actor: Actor): Promise<number> {
    const rows: { n: string }[] = await this.dataSource.query(
      `SELECT count(*) AS n FROM notices n
        WHERE ${VISIBLE}
          AND NOT EXISTS (SELECT 1 FROM notices_read r WHERE r.notice_id = n.id AND r.user_id = $1)`,
      [actor.id, actor.side, actor.clientId, actor.role],
    );
    return Number(rows[0]?.n ?? '0');
  }

  /** A notice the person cannot see looks like one that does not exist. */
  async markRead(actor: Actor, id: string): Promise<void> {
    if (!/^\d{1,18}$/.test(id)) {
      throw new DomainError('not_found');
    }
    const inserted: { notice_id: string }[] = await this.dataSource.query(
      `INSERT INTO notices_read (notice_id, user_id)
       SELECT n.id, $1 FROM notices n WHERE n.id = $5 AND ${VISIBLE}
       ON CONFLICT DO NOTHING RETURNING notice_id`,
      [actor.id, actor.side, actor.clientId, actor.role, id],
    );
    if (inserted.length === 0) {
      const exists: { n: string }[] = await this.dataSource.query(
        `SELECT count(*) AS n FROM notices n WHERE n.id = $5 AND ${VISIBLE}`,
        [actor.id, actor.side, actor.clientId, actor.role, id],
      );
      if (Number(exists[0]?.n ?? '0') === 0) {
        throw new DomainError('not_found');
      }
    }
  }

  async markAllRead(actor: Actor): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO notices_read (notice_id, user_id)
       SELECT n.id, $1 FROM notices n WHERE ${VISIBLE}
       ON CONFLICT DO NOTHING`,
      [actor.id, actor.side, actor.clientId, actor.role],
    );
  }

  private present(row: NoticeRow): NoticeResponse {
    const item = new NoticeResponse();
    item.id = Number(row.id);
    item.event = row.event;
    item.projectId = row.project_id;
    item.params = row.params;
    item.createdAt = row.created_at.toISOString();
    item.read = row.read;
    return item;
  }
}

/**
 * Who sees a notice ($1 person, $2 side, $3 client, $4 role): the same side,
 * the same company, and the role is listed or the person is the addressee.
 */
const VISIBLE = `n.side = $2
          AND (n.side = 'limeira' OR n.client_id = $3)
          AND ($4 = ANY(n.roles) OR n.user_id = $1)`;
