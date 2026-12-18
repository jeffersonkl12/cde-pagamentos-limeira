import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import {
  Actor,
  Clock,
  RULES,
  STAGE_PHASES,
  addBusinessDays,
  isBusinessDate,
  toBusinessDate,
} from '@domain';
import type { BusinessDate } from '@domain';
import {
  DecideReplanningDto,
  ProposeReplanningDto,
} from '../dto/replanning-requests.dto';
import {
  ReplanningResponse,
  ReplanningStageResponse,
} from '../dto/replanning-response.dto';
import { ProjectAccessService } from './project-access.service';
import { ProjectLogService } from './project-log.service';
import { ProjectNotifierService } from './project-notifier.service';

interface StageRow {
  phase: string;
  start_on: string;
  end_on: string;
  real_end_on: string | null;
}

interface StoredStage {
  phase: string;
  startOn: string;
  endOn: string;
  newStartOn: string;
  newEndOn: string;
}

interface ReplanningRow {
  id: string;
  project_id: string;
  status: string;
  reason: string;
  proposed_by: string;
  proposed_at: Date;
  stages: StoredStage[];
  end_before: string;
  end_after: string;
  asks_acknowledgement: boolean;
  decided_at: Date | null;
  answer: string | null;
  acknowledgement: { by: string; at: string } | null;
}

const COLUMNS = `id, project_id, status, reason, proposed_by, proposed_at, stages,
  end_before::text, end_after::text, asks_acknowledgement, decided_at, answer, acknowledgement`;

function stageIndex(phase: string): number {
  return STAGE_PHASES.findIndex((candidate) => candidate === phase);
}

function invalid(field: string, rule: string): DomainError {
  return new DomainError('validation_failed', {
    details: { fields: [{ field, rules: [rule] }] },
  });
}

/** Proposing, deciding and acknowledging a replanning (spec 6.7, RN-PRJ-03). */
@Injectable()
export class ReplanningsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly projectLog: ProjectLogService,
    private readonly notifier: ProjectNotifierService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Limeira sees every replanning; the client only the approved ones (spec RN-VIS-05). */
  async list(actor: Actor, projectId: string): Promise<ReplanningResponse[]> {
    await this.access.load(actor, projectId);
    const rows: ReplanningRow[] = await this.dataSource.query(
      `SELECT ${COLUMNS} FROM replannings
        WHERE project_id = $1 AND ($2 OR status = 'approved') ORDER BY proposed_at DESC`,
      [projectId, actor.side === 'limeira'],
    );
    return rows.map((row) => this.present(row));
  }

  propose(
    actor: Actor,
    projectId: string,
    input: ProposeReplanningDto,
  ): Promise<ReplanningResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'replanning.propose', access);
      this.access.requireActive(access.project);
      const pending: { n: string }[] = await manager.query(
        `SELECT count(*) AS n FROM replannings WHERE project_id = $1 AND status = 'pending'`,
        [projectId],
      );
      if (Number(pending[0]?.n ?? '0') > 0) {
        throw new DomainError('conflict', { rule: 'RN-PRJ-03' });
      }
      const current: StageRow[] = await manager.query(
        `SELECT phase, start_on::text, end_on::text, real_end_on::text
           FROM project_stages WHERE project_id = $1 ORDER BY ord`,
        [projectId],
      );
      const stages = this.validate(current, input);
      const endBefore = current[current.length - 1]?.end_on ?? '';
      const endAfter = this.finalEnd(current, stages);
      const created: { id: string }[] = await manager.query(
        `INSERT INTO replannings (project_id, proposed_by, reason, stages, end_before, end_after, asks_acknowledgement)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7) RETURNING id`,
        [
          projectId,
          actor.id,
          input.reason,
          JSON.stringify(stages),
          endBefore,
          endAfter,
          endBefore !== endAfter,
        ],
      );
      const id = created[0]?.id ?? '';
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'schedule',
        'Replanning proposed',
      );
      await this.audit.record(manager, {
        type: 'project.replanning_proposed',
        summary: 'Replanning proposed',
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { replanningId: id },
      });
      await this.notifier.toManagers(
        manager,
        access.project,
        'replanning_proposed',
      );
      return this.one(manager, id);
    });
  }

  decide(
    actor: Actor,
    replanningId: string,
    input: DecideReplanningDto,
  ): Promise<ReplanningResponse> {
    return this.transactions.run(async (manager) => {
      const projectId = await this.projectOf(manager, replanningId);
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'replanning.decide', access);
      this.access.requireActive(access.project);
      const row = await this.lockPending(manager, replanningId);
      const approve = input.decision === 'approve';
      if (approve) {
        await this.requireStillApplicable(manager, projectId, row.stages);
        await this.applyDates(manager, projectId, row.stages);
      }
      await manager.query(
        `UPDATE replannings SET status = $2, decided_by = $3, decided_at = $5, answer = $4 WHERE id = $1`,
        [
          replanningId,
          approve ? 'approved' : 'refused',
          actor.id,
          input.answer ?? null,
          this.clock.now(),
        ],
      );
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'decision',
        approve ? 'Replanning approved' : 'Replanning refused',
      );
      await this.audit.record(manager, {
        type: approve
          ? 'project.replanning_approved'
          : 'project.replanning_refused',
        summary: approve ? 'Replanning approved' : 'Replanning refused',
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { replanningId },
      });
      await this.notifier.toLimeira(
        manager,
        access.project,
        approve ? 'replanning_approved' : 'replanning_refused',
      );
      if (approve && row.asks_acknowledgement) {
        await this.notifier.toClient(
          manager,
          access.project,
          'replanning_acknowledgement',
        );
      }
      return this.one(manager, replanningId);
    });
  }

  /** The client registers that it knows about the new delivery date (spec RN-PRJ-03). */
  acknowledge(actor: Actor, replanningId: string): Promise<ReplanningResponse> {
    return this.transactions.run(async (manager) => {
      const projectId = await this.projectOf(manager, replanningId);
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'replanning.acknowledge', access);
      this.access.requireActive(access.project);
      const rows: ReplanningRow[] = await manager.query(
        `SELECT ${COLUMNS} FROM replannings WHERE id = $1 FOR UPDATE`,
        [replanningId],
      );
      const row = rows[0];
      if (
        row === undefined ||
        row.status !== 'approved' ||
        !row.asks_acknowledgement ||
        row.acknowledgement !== null
      ) {
        throw new DomainError('conflict', { rule: 'RN-PRJ-03' });
      }
      await manager.query(
        `UPDATE replannings SET acknowledgement = $2::jsonb WHERE id = $1`,
        [
          replanningId,
          JSON.stringify({ by: actor.id, at: this.clock.now().toISOString() }),
        ],
      );
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'decision',
        'Replanning acknowledged',
      );
      await this.audit.record(manager, {
        type: 'project.replanning_acknowledged',
        summary: 'Replanning acknowledged',
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { replanningId },
      });
      await this.notifier.toLimeira(
        manager,
        access.project,
        'replanning_acknowledged',
      );
      return this.one(manager, replanningId);
    });
  }

  /** Only stages not concluded can move, every date must be real and the final delivery cannot be in the past. */
  private validate(
    current: StageRow[],
    input: ProposeReplanningDto,
  ): StoredStage[] {
    const today = this.clock.today();
    const seen = new Set<string>();
    const stages: StoredStage[] = [];
    for (const item of input.stages) {
      const row = current.find((stage) => stage.phase === item.phase);
      if (row === undefined || seen.has(item.phase)) {
        throw invalid('stages', 'unknown_or_duplicate_phase');
      }
      seen.add(item.phase);
      if (row.real_end_on !== null) {
        throw invalid('stages', 'stage_already_concluded');
      }
      if (!isBusinessDate(item.startOn) || !isBusinessDate(item.endOn)) {
        throw invalid('stages', 'invalid_date');
      }
      if (item.endOn < item.startOn) {
        throw invalid('stages', 'end_before_start');
      }
      stages.push({
        phase: row.phase,
        startOn: row.start_on,
        endOn: row.end_on,
        newStartOn: item.startOn,
        newEndOn: item.endOn,
      });
    }
    const endAfter = this.finalEnd(current, stages);
    if (endAfter < today) {
      throw invalid('stages', 'final_delivery_in_the_past');
    }
    const order = [...stages].sort(
      (a, b) => stageIndex(a.phase) - stageIndex(b.phase),
    );
    const changes = order.some(
      (stage) =>
        stage.newStartOn !== stage.startOn || stage.newEndOn !== stage.endOn,
    );
    if (!changes) {
      throw invalid('stages', 'nothing_changes');
    }
    return order;
  }

  private finalEnd(current: StageRow[], stages: StoredStage[]): BusinessDate {
    const last = current[current.length - 1];
    const changed = stages.find((stage) => stage.phase === last?.phase);
    return changed?.newEndOn ?? last?.end_on ?? '';
  }

  /**
   * The request was checked when it was made, but days can pass before it is
   * decided. A stage approved in the meantime keeps its planned dates (they
   * measure its delay, RN-PRJ-02), and a final delivery that is now in the past
   * is refused like it would have been at the request (RN-PRJ-03). The manager
   * refuses it and the coordinator proposes again.
   */
  private async requireStillApplicable(
    manager: EntityManager,
    projectId: string,
    stages: StoredStage[],
  ): Promise<void> {
    const current: StageRow[] = await manager.query(
      `SELECT phase, start_on::text, end_on::text, real_end_on::text
         FROM project_stages WHERE project_id = $1 ORDER BY ord`,
      [projectId],
    );
    const concluded = stages.some((stage) =>
      current.some(
        (row) => row.phase === stage.phase && row.real_end_on !== null,
      ),
    );
    if (concluded) {
      throw new DomainError('conflict', { rule: 'RN-PRJ-02' });
    }
    if (this.finalEnd(current, stages) < this.clock.today()) {
      throw new DomainError('conflict', { rule: 'RN-PRJ-03' });
    }
  }

  /** The planned dates move only here, with the guard of the stage table opened for this transaction (spec RN-PRJ-02). */
  private async applyDates(
    manager: EntityManager,
    projectId: string,
    stages: StoredStage[],
  ): Promise<void> {
    await manager.query(`SELECT set_config('cde.replanning', 'on', true)`);
    for (const stage of stages) {
      await manager.query(
        `UPDATE project_stages SET start_on = $3, end_on = $4 WHERE project_id = $1 AND phase = $2`,
        [projectId, stage.phase, stage.newStartOn, stage.newEndOn],
      );
    }
    await manager.query(`SELECT set_config('cde.replanning', 'off', true)`);
  }

  private async lockPending(
    manager: EntityManager,
    id: string,
  ): Promise<ReplanningRow> {
    const rows: ReplanningRow[] = await manager.query(
      `SELECT ${COLUMNS} FROM replannings WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const row = rows[0];
    if (row === undefined || row.status !== 'pending') {
      throw new DomainError('conflict', { rule: 'RN-PRJ-03' });
    }
    return row;
  }

  private async projectOf(manager: EntityManager, id: string): Promise<string> {
    const rows: { project_id: string }[] = await manager.query(
      `SELECT project_id FROM replannings WHERE id = $1`,
      [id],
    );
    const projectId = rows[0]?.project_id;
    if (projectId === undefined) {
      throw new DomainError('not_found');
    }
    return projectId;
  }

  private async one(
    manager: EntityManager,
    id: string,
  ): Promise<ReplanningResponse> {
    const rows: ReplanningRow[] = await manager.query(
      `SELECT ${COLUMNS} FROM replannings WHERE id = $1`,
      [id],
    );
    const row = rows[0];
    if (row === undefined) {
      throw new DomainError('not_found');
    }
    return this.present(row);
  }

  private present(row: ReplanningRow): ReplanningResponse {
    const response = new ReplanningResponse();
    response.id = row.id;
    response.projectId = row.project_id;
    response.status = row.status;
    response.reason = row.reason;
    response.proposedBy = row.proposed_by;
    response.proposedAt = row.proposed_at.toISOString();
    response.decisionDueOn = addBusinessDays(
      toBusinessDate(row.proposed_at),
      RULES.replanningDecisionBusinessDays,
    );
    response.stages = row.stages.map((stage) => {
      const item = new ReplanningStageResponse();
      item.phase = stage.phase;
      item.startOn = stage.startOn;
      item.endOn = stage.endOn;
      item.newStartOn = stage.newStartOn;
      item.newEndOn = stage.newEndOn;
      return item;
    });
    response.endBefore = row.end_before;
    response.endAfter = row.end_after;
    response.asksAcknowledgement = row.asks_acknowledgement;
    response.decidedAt = row.decided_at?.toISOString() ?? null;
    response.answer = row.answer;
    response.acknowledgement = row.acknowledgement;
    return response;
  }
}
