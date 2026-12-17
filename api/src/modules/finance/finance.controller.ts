import { Controller, Get, Param, Query } from '@nestjs/common';
import { Authorize, CurrentActor, Page, decodeCursor, toPage } from '@common';
import type { Actor } from '@domain';
import { ProjectAccessService } from '@projects';
import { FinanceReportQuery, MilestonesQuery } from './dto/finance-query.dto';
import {
  FinanceReportResponse,
  MilestoneResponse,
} from './dto/finance-response.dto';
import { FinanceReportService } from './services/finance-report.service';
import { MilestonesService } from './services/milestones.service';

const NO_DUE_DATE = '9999-12-31';

@Controller()
export class FinanceController {
  constructor(
    private readonly milestones: MilestonesService,
    private readonly reports: FinanceReportService,
    private readonly access: ProjectAccessService,
  ) {}

  /** The payment milestones, the ones due first at the top (spec RF-FIN-04). */
  @Authorize('amount.view')
  @Get('finance/milestones')
  async list(
    @CurrentActor() actor: Actor,
    @Query() query: MilestonesQuery,
  ): Promise<Page<MilestoneResponse>> {
    const after = decodeCursor(query.cursor);
    const sorted = (
      await this.milestones.list(actor, {
        clientId: query.clientId,
        projectId: query.projectId,
        status: query.status,
      })
    )
      .map((item) => ({ item, key: sortKey(item) }))
      .sort((a, b) =>
        (a.key.sortKey + a.key.id).localeCompare(b.key.sortKey + b.key.id),
      );
    const rest =
      after === undefined
        ? sorted
        : sorted.filter(
            ({ key }) =>
              key.sortKey > after.sortKey ||
              (key.sortKey === after.sortKey && key.id > after.id),
          );
    const page = toPage(
      rest.slice(0, query.limit + 1),
      query.limit,
      ({ key }) => key,
    );
    return { ...page, items: page.items.map(({ item }) => item) };
  }

  @Authorize('amount.view')
  @Get('finance/report')
  report(
    @CurrentActor() actor: Actor,
    @Query() query: FinanceReportQuery,
  ): Promise<FinanceReportResponse> {
    return this.reports.build(actor, query);
  }

  /** The installments of one project (spec `GET /projetos/{id}/parcelas`). */
  @Authorize('amount.view')
  @Get('projects/:id/installments')
  async ofProject(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<MilestoneResponse[]> {
    const { project } = await this.access.load(actor, id);
    return this.milestones.list(actor, { projectId: project.id });
  }
}

function sortKey(item: MilestoneResponse): { sortKey: string; id: string } {
  return {
    sortKey: item.dueOn ?? NO_DUE_DATE,
    id: `${item.proposalId}/${item.n}`,
  };
}
