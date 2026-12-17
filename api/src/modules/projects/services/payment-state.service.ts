import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { addDays, toBusinessDate } from '@domain';
import type { BusinessDate, Interval } from '@domain';

/**
 * What the project needs to know about the money, read straight from the
 * contracting tables so the two areas stay decoupled (spec RN-FIN-05, RN-FIN-06).
 */
@Injectable()
export class PaymentStateService {
  /**
   * The executive stage cannot start, and nothing of it can be published or
   * commented, while installment 2 is released and unpaid (spec RN-FIN-05).
   */
  async executiveGated(
    manager: EntityManager,
    proposalId: string,
  ): Promise<boolean> {
    const rows: { n: string }[] = await manager.query(
      `SELECT count(*) AS n FROM installments
        WHERE proposal_id = $1 AND n = 2 AND released_at IS NOT NULL AND paid_at IS NULL`,
      [proposalId],
    );
    return Number(rows[0]?.n ?? '0') > 0;
  }

  /**
   * The days the project is paused: from the day after a charge falls due until
   * it is paid, replaced by a new charge, or the client sends a receipt that was
   * not returned. A replaced charge keeps the pause it caused (spec RN-FIN-03);
   * the pause is derived, never set by hand (spec RN-FIN-06).
   */
  async pauses(
    manager: EntityManager,
    proposalId: string,
    today: BusinessDate,
  ): Promise<Interval[]> {
    const rows: { due_on: string; ended_at: Date | null }[] =
      await manager.query(
        `SELECT c.due_on::text AS due_on,
              least(
                i.paid_at,
                c.cancelled_at,
                (SELECT min(r.submitted_at) FROM payment_receipts r
                  WHERE r.proposal_id = c.proposal_id AND r.installment_n = c.installment_n
                    AND r.status <> 'returned')
              ) AS ended_at
         FROM charges c
         JOIN installments i ON i.proposal_id = c.proposal_id AND i.n = c.installment_n
        WHERE c.proposal_id = $1`,
        [proposalId],
      );
    const tomorrow = addDays(today, 1);
    const intervals: Interval[] = [];
    for (const row of rows) {
      const from = addDays(row.due_on, 1);
      const to =
        row.ended_at === null ? tomorrow : toBusinessDate(row.ended_at);
      if (from < to) {
        intervals.push({ from, to });
      }
    }
    return intervals;
  }

  async isPaused(
    manager: EntityManager,
    proposalId: string,
    today: BusinessDate,
  ): Promise<boolean> {
    const pauses = await this.pauses(manager, proposalId, today);
    return pauses.some(
      (interval) => interval.from <= today && today < interval.to,
    );
  }
}
