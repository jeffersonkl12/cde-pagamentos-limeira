import { Injectable } from '@nestjs/common';
import { isIP } from 'node:net';
import type { EntityManager } from 'typeorm';
import { JsonValue, RequestContext } from '@common';
import { AppConfig } from '@config';
import { isRelayedEvent } from '@domain';

/** Outbox kind of an event waiting to go to n8n; its payload is just the event id (spec 9.3). */
export const N8N_EVENT = 'n8n.event';

export interface AuditRecord {
  /** Stable machine name, such as `auth.login` or `proposal.approved`. */
  readonly type: string;
  readonly summary: string;
  readonly entity?: string;
  readonly entityId?: string;
  readonly clientId?: string;
  /** Overrides the user taken from the request, for events with no session (a failed login). */
  readonly userId?: string;
  readonly details?: { readonly [key: string]: JsonValue };
}

/**
 * Writes audit events inside the caller's transaction, so an event exists if
 * and only if the change it describes was committed (spec ADR-12, RNF-05).
 * Never put secrets or tokens in `summary` or `details` (spec SEG-17).
 */
@Injectable()
export class AuditService {
  constructor(
    private readonly context: RequestContext,
    private readonly config: AppConfig,
  ) {}

  /** The request IP when it is a real address; the context holds a placeholder when Express could not tell. */
  private validIp(): string | null {
    const ip = this.context.ip;
    return ip !== undefined && isIP(ip) !== 0 ? ip : null;
  }

  async record(manager: EntityManager, record: AuditRecord): Promise<void> {
    // Plain SQL: the recursive JSON type is too deep for TypeORM's insert typing.
    const inserted: { id: string }[] = await manager.query(
      `INSERT INTO events
         (type, summary, entity, entity_id, client_id, user_id, details, ip, request_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::inet, $9)
       RETURNING id`,
      [
        record.type,
        record.summary,
        record.entity ?? null,
        record.entityId ?? null,
        record.clientId ?? null,
        record.userId ?? this.context.userId ?? null,
        JSON.stringify(record.details ?? {}),
        this.validIp(),
        this.context.requestId ?? null,
      ],
    );
    // In the same transaction, so the event is relayed if and only if it was committed (spec ADR-12).
    const id = inserted[0]?.id;
    if (
      id !== undefined &&
      this.config.n8n !== null &&
      isRelayedEvent(record.type)
    ) {
      await manager.query(
        `INSERT INTO outbox (kind, payload) VALUES ($1, $2::jsonb)`,
        [N8N_EVENT, JSON.stringify({ eventId: id })],
      );
    }
  }
}
