import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { DomainError } from '@common';
import { APPROVAL_PHASES, PLAN_DISCIPLINES, previousPhase } from '@domain';
import type { ApprovalPhase } from '@domain';
import { PaymentStateService, ProjectEntity } from '@projects';

export type PhaseStatus =
  | 'unavailable'
  | 'available'
  | 'in_approval'
  | 'adjustments_requested'
  | 'approved';

export interface PhaseState {
  readonly phase: ApprovalPhase;
  readonly status: PhaseStatus;
  readonly approvedAt: Date | null;
  readonly approvalDueOn: string | null;
  /** The executive stage is held by an unpaid installment 2 (spec RN-FIN-05). */
  readonly gated: boolean;
  readonly adjustments: { notes: string; at: Date } | null;
}

interface PhaseRow {
  phase: ApprovalPhase;
  approved_at: Date | null;
  approval_due_on: string | null;
  response_action: string | null;
  response_notes: string | null;
  response_at: Date | null;
}

/** Works out where each phase of a project stands (spec 6.3). The state is derived from rows, never stored as a status. */
@Injectable()
export class PhasesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly payments: PaymentStateService,
  ) {}

  async states(
    manager: EntityManager,
    project: ProjectEntity,
  ): Promise<Record<ApprovalPhase, PhaseState>> {
    const rows: PhaseRow[] = await manager.query(
      `SELECT phase, approved_at, approval_due_on::text, response_action, response_notes, response_at
         FROM project_phases WHERE project_id = $1`,
      [project.id],
    );
    const gated = await this.payments.executiveGated(
      manager,
      project.proposalId,
    );
    const inApproval = await this.inApproval(manager, project);
    const result: Partial<Record<ApprovalPhase, PhaseState>> = {};
    for (const phase of APPROVAL_PHASES) {
      const row = rows.find((candidate) => candidate.phase === phase);
      const previous = previousPhase(phase);
      const previousDone =
        previous === null || result[previous]?.status === 'approved';
      const adjustments =
        row?.response_action === 'refuse' && row.response_at !== null
          ? { notes: row.response_notes ?? '', at: row.response_at }
          : null;
      let status: PhaseStatus;
      if (row?.approved_at !== null && row?.approved_at !== undefined) {
        status = 'approved';
      } else if (!previousDone || (phase === 'executive' && gated)) {
        status = 'unavailable';
      } else if (adjustments !== null) {
        status = 'adjustments_requested';
      } else if (inApproval[phase]) {
        status = 'in_approval';
      } else {
        status = 'available';
      }
      result[phase] = {
        phase,
        status,
        approvedAt: row?.approved_at ?? null,
        approvalDueOn: row?.approval_due_on ?? null,
        gated: phase === 'executive' && gated && status === 'unavailable',
        adjustments,
      };
    }
    return {
      preliminary: this.pick(result, 'preliminary'),
      conceptual: this.pick(result, 'conceptual'),
      basic: this.pick(result, 'basic'),
      executive: this.pick(result, 'executive'),
    };
  }

  async state(
    manager: EntityManager,
    project: ProjectEntity,
    phase: ApprovalPhase,
  ): Promise<PhaseState> {
    return (await this.states(manager, project))[phase];
  }

  /** A model phase accepts a new revision, a set or a note only while it is open to work (spec RN-APR-01, RN-FIN-05). */
  requireOpen(state: PhaseState): void {
    if (state.status === 'approved') {
      throw new DomainError('conflict', { rule: 'RN-APR-04' });
    }
    if (state.status === 'unavailable') {
      throw new DomainError('conflict', {
        rule: state.gated ? 'RN-FIN-05' : 'RN-APR-01',
      });
    }
  }

  /** Whether each phase has something shared and waiting for the client (spec RN-APR-03). */
  private async inApproval(
    manager: EntityManager,
    project: ProjectEntity,
  ): Promise<Record<ApprovalPhase, boolean>> {
    const model: { phase: string }[] = await manager.query(
      `SELECT DISTINCT ON (phase) phase FROM model_revisions
        WHERE project_id = $1 AND state = 'shared' AND for_approval
        ORDER BY phase, created_at DESC`,
      [project.id],
    );
    const sets: { discipline: string }[] = await manager.query(
      `SELECT DISTINCT discipline FROM sheet_sets WHERE project_id = $1`,
      [project.id],
    );
    const covered = PLAN_DISCIPLINES[project.plan].every((discipline) =>
      sets.some((row) => row.discipline === discipline),
    );
    return {
      preliminary: false,
      conceptual: model.some((row) => row.phase === 'conceptual'),
      basic: model.some((row) => row.phase === 'basic'),
      executive: covered,
    };
  }

  private pick(
    states: Partial<Record<ApprovalPhase, PhaseState>>,
    phase: ApprovalPhase,
  ): PhaseState {
    const state = states[phase];
    if (state === undefined) {
      throw new DomainError('internal_error');
    }
    return state;
  }
}
