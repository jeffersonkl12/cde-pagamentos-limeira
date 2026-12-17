import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { JsonValue } from '@common';

/**
 * Queues a message (e-mail, webhook) inside the caller's transaction, so it
 * exists if and only if the change that caused it was committed (spec ADR-12).
 * A job delivers it later and clears the payload once sent: payloads may hold
 * single-use tokens, which must not outlive their delivery.
 */
@Injectable()
export class OutboxService {
  async enqueue(
    manager: EntityManager,
    kind: string,
    payload: { readonly [key: string]: JsonValue },
  ): Promise<void> {
    await manager.query(
      `INSERT INTO outbox (kind, payload) VALUES ($1, $2::jsonb)`,
      [kind, JSON.stringify(payload)],
    );
  }
}
