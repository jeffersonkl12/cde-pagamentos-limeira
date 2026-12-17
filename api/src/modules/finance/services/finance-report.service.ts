import { Injectable } from '@nestjs/common';
import {
  AGING_BUCKETS,
  INSTALLMENT_STATUSES,
  Clock,
  agingBucket,
  toBusinessDate,
} from '@domain';
import type { Actor } from '@domain';
import {
  AgingTotal,
  ClientTotal,
  FinanceReportResponse,
  MilestoneResponse,
  MonthTotal,
  StatusTotal,
} from '../dto/finance-response.dto';
import { FinanceReportQuery } from '../dto/finance-query.dto';
import { MilestonesService } from './milestones.service';

/** Totals the milestones the person may see (spec M10 "relatórios"). */
@Injectable()
export class FinanceReportService {
  constructor(
    private readonly milestones: MilestonesService,
    private readonly clock: Clock,
  ) {}

  async build(
    actor: Actor,
    query: FinanceReportQuery,
  ): Promise<FinanceReportResponse> {
    const items = await this.milestones.list(actor, {
      clientId: query.clientId,
    });
    const report = new FinanceReportResponse();
    report.asOf = this.clock.today();
    report.contractedCents = sum(items);
    report.paidCents = sum(items.filter((item) => item.status === 'paid'));
    report.plannedCents = sum(
      items.filter((item) => item.status === 'planned'),
    );
    report.overdueCents = sum(
      items.filter((item) => item.status === 'overdue'),
    );
    report.openCents =
      report.contractedCents - report.paidCents - report.plannedCents;
    report.byStatus = INSTALLMENT_STATUSES.map((status) => {
      const group = items.filter((item) => item.status === status);
      const total = new StatusTotal();
      total.status = status;
      total.count = group.length;
      total.valueCents = sum(group);
      return total;
    });
    report.aging = AGING_BUCKETS.map((bucket) => {
      const group = items.filter(
        (item) =>
          item.status === 'overdue' && agingBucket(item.daysOverdue) === bucket,
      );
      const total = new AgingTotal();
      total.bucket = bucket;
      total.count = group.length;
      total.valueCents = sum(group);
      return total;
    });
    report.paidByMonth = this.paidByMonth(items, query);
    report.byClient = this.byClient(items);
    return report;
  }

  private paidByMonth(
    items: readonly MilestoneResponse[],
    query: FinanceReportQuery,
  ): MonthTotal[] {
    const months = new Map<string, MonthTotal>();
    for (const item of items) {
      if (item.paidAt === null) {
        continue;
      }
      const day = toBusinessDate(new Date(item.paidAt));
      if (
        (query.from !== undefined && day < query.from) ||
        (query.to !== undefined && day > query.to)
      ) {
        continue;
      }
      const key = day.slice(0, 7);
      const total = months.get(key) ?? this.emptyMonth(key);
      total.count += 1;
      total.valueCents += item.valueCents;
      months.set(key, total);
    }
    return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
  }

  private emptyMonth(month: string): MonthTotal {
    const total = new MonthTotal();
    total.month = month;
    total.count = 0;
    total.valueCents = 0;
    return total;
  }

  private byClient(items: readonly MilestoneResponse[]): ClientTotal[] {
    const clients = new Map<string, ClientTotal>();
    for (const item of items) {
      const total = clients.get(item.clientId) ?? this.emptyClient(item);
      total.contractedCents += item.valueCents;
      if (item.status === 'paid') {
        total.paidCents += item.valueCents;
      } else if (item.status !== 'planned') {
        total.openCents += item.valueCents;
      }
      if (item.status === 'overdue') {
        total.overdueCents += item.valueCents;
      }
      clients.set(item.clientId, total);
    }
    return [...clients.values()].sort((a, b) =>
      a.clientName.localeCompare(b.clientName),
    );
  }

  private emptyClient(item: MilestoneResponse): ClientTotal {
    const total = new ClientTotal();
    total.clientId = item.clientId;
    total.clientName = item.clientName;
    total.contractedCents = 0;
    total.paidCents = 0;
    total.openCents = 0;
    total.overdueCents = 0;
    return total;
  }
}

function sum(items: readonly MilestoneResponse[]): number {
  return items.reduce((total, item) => total + item.valueCents, 0);
}
