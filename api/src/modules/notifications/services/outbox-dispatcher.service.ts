import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { N8N_EVENT } from '@audit';
import type { JsonValue } from '@common';
import { AppConfig } from '@config';
import { isExhausted, retryDelaySeconds } from '@domain';
import { renderEmail } from '../templates/email-templates';
import { Mailer } from './mailer';
import { WebhookSender } from './webhook-sender.service';

/** The outbox kinds that become an e-mail. */
export const EMAIL_KINDS = [
  'invitation.email',
  'contract.email',
  'project.email',
  'proposal_request.out_of_scope.email',
] as const;

const BATCH_SIZE = 50;
const LEASE_SECONDS = 300;
const MAX_ERROR_LENGTH = 300;
const WEBHOOK_SCHEMA = 1;

interface OutboxRow {
  id: string;
  kind: string;
  payload: { readonly [key: string]: JsonValue };
  attempts: number;
}

export interface DispatchReport {
  readonly sent: number;
  readonly failed: number;
  /** Messages that used every attempt and now wait for an operator. */
  readonly dead: number;
}

function recipientsOf(payload: OutboxRow['payload']): string[] {
  const to = payload.to;
  if (typeof to === 'string') {
    return [to];
  }
  return Array.isArray(to)
    ? to.filter((item): item is string => typeof item === 'string')
    : [];
}

function reasonOf(error: unknown): string {
  const message = error instanceof Error ? error.message : 'unknown error';
  return message.slice(0, MAX_ERROR_LENGTH);
}

/**
 * Delivers what the commands queued in the outbox (spec ADR-12, 9.3, 9.4): the
 * e-mails through SMTP and the audit events to n8n. A worker runs it every few
 * seconds. Each message is leased before it is sent, so two workers never send
 * the same one, and a crash only delays it. A failure waits longer each time
 * (30 s doubling up to one hour); after 20 failures the message is marked dead.
 * A delivered message loses its payload: it may hold a single-use token (SEG-17).
 */
@Injectable()
export class OutboxDispatcher {
  private readonly logger = new Logger(OutboxDispatcher.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: AppConfig,
    private readonly mailer: Mailer,
    private readonly webhook: WebhookSender,
  ) {}

  async dispatch(limit: number = BATCH_SIZE): Promise<DispatchReport> {
    const kinds: string[] = [];
    if (this.mailer.enabled) {
      kinds.push(...EMAIL_KINDS);
    }
    if (this.config.n8n !== null) {
      kinds.push(N8N_EVENT);
    }
    if (kinds.length === 0) {
      return { sent: 0, failed: 0, dead: 0 };
    }
    const rows = await this.lease(kinds, limit);
    const report = { sent: 0, failed: 0, dead: 0 };
    const events = rows.filter((row) => row.kind === N8N_EVENT);
    if (events.length > 0) {
      this.add(report, await this.relay(events));
    }
    for (const row of rows.filter((item) => item.kind !== N8N_EVENT)) {
      this.add(report, await this.email(row));
    }
    return report;
  }

  /** Messages that were not delivered after the alarm time, dead ones included (spec OP-05). */
  async stuck(minutes: number): Promise<number> {
    const rows: { n: string }[] = await this.dataSource.query(
      `SELECT count(*) AS n FROM outbox
        WHERE processed_at IS NULL AND created_at < now() - make_interval(mins => $1)`,
      [minutes],
    );
    return Number(rows[0]?.n ?? '0');
  }

  private add(
    report: { sent: number; failed: number; dead: number },
    part: DispatchReport,
  ): void {
    report.sent += part.sent;
    report.failed += part.failed;
    report.dead += part.dead;
  }

  /** Takes the due messages for a few minutes, so another worker skips them. */
  private async lease(kinds: string[], limit: number): Promise<OutboxRow[]> {
    // The CTE makes the driver return plain rows: a bare UPDATE ... RETURNING comes back as [rows, count].
    const rows: OutboxRow[] = await this.dataSource.query(
      `WITH leased AS (
         UPDATE outbox SET available_at = now() + make_interval(secs => $3)
          WHERE id IN (
            SELECT id FROM outbox
             WHERE processed_at IS NULL AND dead_at IS NULL
               AND available_at <= now() AND kind = ANY($1::text[])
             ORDER BY id LIMIT $2 FOR UPDATE SKIP LOCKED)
          RETURNING id, kind, payload, attempts)
       SELECT id, kind, payload, attempts FROM leased`,
      [kinds, limit, LEASE_SECONDS],
    );
    return rows.sort((a, b) => Number(a.id) - Number(b.id));
  }

  private async email(row: OutboxRow): Promise<DispatchReport> {
    const recipients = recipientsOf(row.payload);
    const content = renderEmail(row.kind, row.payload, {
      publicUrl: this.config.publicUrl,
    });
    const failed: string[] = [];
    let reason = '';
    for (const to of recipients) {
      try {
        await this.mailer.send({ to, ...content });
      } catch (error) {
        failed.push(to);
        reason = reasonOf(error);
      }
    }
    if (failed.length === 0) {
      await this.done([row.id]);
      return { sent: 1, failed: 0, dead: 0 };
    }
    // Only who did not get it is tried again, so nobody receives the same e-mail twice.
    return this.fail([row], reason, failed);
  }

  private async relay(rows: OutboxRow[]): Promise<DispatchReport> {
    const settings = this.config.n8n;
    if (settings === null) {
      return { sent: 0, failed: 0, dead: 0 };
    }
    const ids = rows
      .map((row) => row.payload.eventId)
      .filter(
        (id): id is string | number =>
          typeof id === 'string' || typeof id === 'number',
      );
    try {
      const events: {
        id: string;
        occurred_at: Date;
        type: string;
        summary: string;
        entity: string | null;
        entity_id: string | null;
        client_id: string | null;
        user_id: string | null;
        details: JsonValue;
        request_id: string | null;
      }[] = await this.dataSource.query(
        `SELECT id, occurred_at, type, summary, entity, entity_id, client_id, user_id, details, request_id
           FROM events WHERE id = ANY($1::bigint[]) ORDER BY id`,
        [ids],
      );
      // `eventos` is the name n8n's workflow already reads (spec 9.3); n8n drops repeats by `id`.
      const body = JSON.stringify({
        schema: WEBHOOK_SCHEMA,
        eventos: events.map((event) => ({
          id: Number(event.id),
          type: event.type,
          at: event.occurred_at.toISOString(),
          summary: event.summary,
          entity: event.entity,
          entityId: event.entity_id,
          clientId: event.client_id,
          userId: event.user_id,
          details: event.details,
          requestId: event.request_id,
        })),
      });
      await this.webhook.post(settings, body);
    } catch (error) {
      return this.fail(rows, reasonOf(error));
    }
    await this.done(rows.map((row) => row.id));
    return { sent: rows.length, failed: 0, dead: 0 };
  }

  private async done(ids: string[]): Promise<void> {
    await this.dataSource.query(
      `UPDATE outbox SET processed_at = now(), payload = '{}'::jsonb, last_error = NULL
        WHERE id = ANY($1::bigint[])`,
      [ids],
    );
  }

  private async fail(
    rows: OutboxRow[],
    reason: string,
    stillTo?: string[],
  ): Promise<DispatchReport> {
    let dead = 0;
    for (const row of rows) {
      const failures = row.attempts + 1;
      if (isExhausted(failures)) {
        dead += 1;
        this.logger.error(
          `Outbox message ${row.id} (${row.kind}) gave up after ${failures} attempts`,
        );
      }
      await this.dataSource.query(
        `UPDATE outbox
            SET attempts = $2, last_error = $3,
                payload = (CASE WHEN $6::jsonb IS NULL THEN payload ELSE jsonb_set(payload, '{to}', $6::jsonb) END) - $7::text,
                dead_at = CASE WHEN $5 THEN now() ELSE NULL END,
                available_at = now() + make_interval(secs => $4)
          WHERE id = $1`,
        [
          row.id,
          failures,
          reason,
          retryDelaySeconds(failures),
          isExhausted(failures),
          stillTo === undefined ? null : JSON.stringify(stillTo),
          // A message nobody will deliver must not keep a single-use token (SEG-17); `-` drops this key.
          isExhausted(failures) ? 'token' : '',
        ],
      );
    }
    return { sent: 0, failed: rows.length - dead, dead };
  }
}
