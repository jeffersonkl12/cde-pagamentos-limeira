import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DomainError } from '@common';
import { Clock, daysOverdue, installmentStatus, milestoneOf } from '@domain';
import type { Actor, BusinessDate, InstallmentStatus } from '@domain';
import { MilestoneResponse } from '../dto/finance-response.dto';

interface MilestoneRow {
  proposal_id: string;
  n: number;
  percentage: number;
  value_cents: string;
  released_at: Date | null;
  paid_at: Date | null;
  method: string | null;
  client_id: string;
  client_name: string;
  project_id: string | null;
  worksite: string;
  charge_id: string | null;
  due_on: string | null;
  latest_receipt: 'sent' | 'confirmed' | 'returned' | null;
  reissues: string;
}

export interface MilestoneFilter {
  readonly clientId?: string;
  readonly projectId?: string;
  readonly status?: InstallmentStatus;
}

/**
 * The installments of every contracting the person may see, as payment
 * milestones (spec RF-FIN-04). Visibility follows RN-FIN-07: the Limeira
 * master sees every company, a client master or finance person only their own
 * (decision D-02: all of its projects).
 */
@Injectable()
export class MilestonesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  async list(
    actor: Actor,
    filter: MilestoneFilter,
  ): Promise<MilestoneResponse[]> {
    const clientId = this.scope(actor, filter.clientId);
    const today = this.clock.today();
    const rows: MilestoneRow[] = await this.dataSource.query(
      `SELECT i.proposal_id, i.n, i.percentage, i.value_cents, i.released_at, i.paid_at, i.method,
              p.client_id, c.trade_name AS client_name,
              pr.id AS project_id, p.worksite,
              ch.id AS charge_id, ch.due_on::text AS due_on,
              (SELECT r.status FROM payment_receipts r
                WHERE r.proposal_id = i.proposal_id AND r.installment_n = i.n
                ORDER BY r.submitted_at DESC, r.id DESC LIMIT 1) AS latest_receipt,
              (SELECT count(*) FROM charges x
                WHERE x.proposal_id = i.proposal_id AND x.installment_n = i.n
                  AND x.cancelled_at IS NOT NULL) AS reissues
         FROM installments i
         JOIN proposals p ON p.id = i.proposal_id
         JOIN clients c ON c.id = p.client_id
         LEFT JOIN projects pr ON pr.id = p.project_id
         LEFT JOIN charges ch ON ch.proposal_id = i.proposal_id
                             AND ch.installment_n = i.n AND ch.cancelled_at IS NULL
        WHERE p.contracting_cancelled IS NULL
          AND ($1::text IS NULL OR p.client_id = $1)
          AND ($2::text IS NULL OR pr.id = $2)
        ORDER BY i.proposal_id, i.n`,
      [clientId ?? null, filter.projectId ?? null],
    );
    return rows
      .map((row) => this.present(row, today))
      .filter(
        (item) => filter.status === undefined || item.status === filter.status,
      );
  }

  /** The company a query is limited to: a client's own, or the one a Limeira master asked for. */
  private scope(
    actor: Actor,
    requested: string | undefined,
  ): string | undefined {
    if (actor.side === 'client') {
      if (requested !== undefined && requested !== actor.clientId) {
        throw new DomainError('forbidden');
      }
      return actor.clientId ?? undefined;
    }
    return requested;
  }

  private present(row: MilestoneRow, today: BusinessDate): MilestoneResponse {
    const status = installmentStatus({
      released: row.released_at !== null,
      paid: row.paid_at !== null,
      dueOn: row.due_on,
      latestReceipt: row.latest_receipt,
      today,
    });
    const item = new MilestoneResponse();
    item.proposalId = row.proposal_id;
    item.projectId = row.project_id;
    item.worksite = row.worksite;
    item.clientId = row.client_id;
    item.clientName = row.client_name;
    item.n = row.n;
    item.milestone = milestoneOf(row.n) ?? 'contract_signed';
    item.percentage = row.percentage;
    item.valueCents = Number(row.value_cents);
    item.status = status;
    item.releasedAt = row.released_at?.toISOString() ?? null;
    item.chargeId = row.charge_id;
    item.dueOn = row.due_on;
    item.daysOverdue =
      status === 'overdue' && row.due_on !== null
        ? daysOverdue(row.due_on, today)
        : 0;
    item.reissues = Number(row.reissues);
    item.paidAt = row.paid_at?.toISOString() ?? null;
    item.method = row.method;
    return item;
  }
}
