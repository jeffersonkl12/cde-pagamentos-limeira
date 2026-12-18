import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  Actor,
  Clock,
  StagePhase,
  TimelineRow,
  addDays,
  approvalDeadline,
  buildTimeline,
  isApprovalPhase,
  waitedBusinessDays,
} from '@domain';
import type { ApprovalPhase, Interval, StageFacts } from '@domain';
import type { EntityManager } from 'typeorm';
import type { ProjectEntity } from '../entities/project.entity';
import { ProjectAccessService } from './project-access.service';
import { PaymentStateService } from './payment-state.service';
import { WaitingService } from './waiting.service';

interface StageRow {
  phase: StagePhase;
  start_on: string;
  end_on: string;
  real_start_on: string | null;
  real_end_on: string | null;
}

/** Pauses can start before the project does (the first charge falls due before the start). */
const PAUSE_COUNTING_START = '2000-01-01';

export class ScheduleResponse {
  projectId!: string;
  rows!: TimelineRow[];
  /** Paused by an overdue installment: derived, never set by hand (spec RN-FIN-06). */
  paused!: boolean;
  /** Business days the client has been holding the project up through overdue payments; never added to Limeira's delay. */
  clientWaitBusinessDays!: number;
}

@Injectable()
export class ProjectTimelineService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly payments: PaymentStateService,
    private readonly waiting: WaitingService,
    private readonly clock: Clock,
  ) {}

  async get(actor: Actor, id: string): Promise<ScheduleResponse> {
    const { project } = await this.access.load(actor, id);
    const manager = this.dataSource.manager;
    const today = this.clock.today();
    const stages: StageRow[] = await manager.query(
      `SELECT phase, start_on::text, end_on::text, real_start_on::text, real_end_on::text
         FROM project_stages WHERE project_id = $1 ORDER BY ord`,
      [id],
    );
    const facts: StageFacts[] = stages.map((row, index) => ({
      phase: row.phase,
      startOn: row.start_on,
      endOn: row.end_on,
      // The first stage starts on its own day, as the view shows (spec RN-PRJ-02).
      realStartOn:
        row.real_start_on ??
        (index === 0 && row.start_on <= today ? row.start_on : null),
      realEndOn: row.real_end_on,
    }));
    const pauses = await this.payments.pauses(
      manager,
      project.proposalId,
      today,
    );
    const response = new ScheduleResponse();
    response.projectId = id;
    response.rows = buildTimeline({
      stages: facts,
      today,
      limeiraWaitBusinessDays: await this.limeiraWait(project.id, facts),
      executiveGated: await this.payments.executiveGated(
        manager,
        project.proposalId,
      ),
    });
    response.paused = pauses.some(
      (interval) => interval.from <= today && today < interval.to,
    );
    // Both kinds of client wait can overlap: the union is counted, never the sum (spec 18.3.3).
    const overdue = await this.overdueApprovals(manager, project, today);
    response.clientWaitBusinessDays = waitedBusinessDays(
      [...pauses, ...overdue],
      PAUSE_COUNTING_START,
      today,
    );
    return response;
  }

  /**
   * The days after the client's approval deadline, counting what Limeira made the
   * client wait, while nothing was answered (spec 18.3.4: "aprovação vencida").
   * A refused revision stops the client's clock until Limeira shares a new one.
   */
  private async overdueApprovals(
    manager: EntityManager,
    project: ProjectEntity,
    today: string,
  ): Promise<Interval[]> {
    const rows: { phase: ApprovalPhase; approval_due_on: string }[] =
      await manager.query(
        `SELECT phase, approval_due_on::text FROM project_phases
          WHERE project_id = $1 AND approved_at IS NULL AND approval_due_on IS NOT NULL
            AND response_action IS DISTINCT FROM 'refuse'`,
        [project.id],
      );
    const intervals: Interval[] = [];
    for (const row of rows) {
      const wait = await this.waiting.limeiraWait(manager, project, row.phase);
      const dueOn = approvalDeadline(row.approval_due_on, 0, wait);
      const from = addDays(dueOn, 1);
      const to = addDays(today, 1);
      if (from < to) {
        intervals.push({ from, to });
      }
    }
    return intervals;
  }

  /** The days the client waited for Limeira on the notes of the stage in progress (spec 18.3.3). */
  private async limeiraWait(
    projectId: string,
    facts: readonly StageFacts[],
  ): Promise<Partial<Record<StagePhase, number>>> {
    const current = facts.find(
      (stage) => stage.realStartOn !== null && stage.realEndOn === null,
    );
    if (
      current === undefined ||
      current.realStartOn === null ||
      !isApprovalPhase(current.phase) ||
      current.phase === 'preliminary'
    ) {
      return {};
    }
    const days = await this.waiting.waitedSince(
      this.dataSource.manager,
      projectId,
      current.phase,
      current.realStartOn,
    );
    return { [current.phase]: days };
  }
}
