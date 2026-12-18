import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { ContractingService } from '@contracting';
import { TransactionService } from '@database';
import { Actor, Clock, isApprovalPhase } from '@domain';
import type { ApprovalPhase } from '@domain';
import {
  DeliveryService,
  ProjectAccessService,
  ProjectLogService,
  ProjectNotifierService,
} from '@projects';
import { ProposalEntity } from '@proposals';
import {
  ApprovePhaseDto,
  RequestAdjustmentsDto,
} from '../dto/stage-requests.dto';
import { PhaseDetailResponse } from '../dto/stage-response.dto';
import { PhaseState, PhasesService } from './phases.service';
import { StageProgressService } from './stage-progress.service';
import { StagesQueryService } from './stages-query.service';

/** Approving a stage and asking for adjustments, both by the client's coordinator (spec RN-APR-04, RN-APR-05). */
@Injectable()
export class ApprovalsService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly phases: PhasesService,
    private readonly progress: StageProgressService,
    private readonly query: StagesQueryService,
    private readonly contracting: ContractingService,
    private readonly projectLog: ProjectLogService,
    private readonly notifier: ProjectNotifierService,
    private readonly audit: AuditService,
    private readonly delivery: DeliveryService,
    private readonly clock: Clock,
  ) {}

  /**
   * Approves the stage. It is irreversible. The project row lock makes two
   * simultaneous approvals run one after the other: the second one finds the
   * stage approved and is refused (spec T-CONC-01).
   */
  approve(
    actor: Actor,
    projectId: string,
    phaseName: string,
    input: ApprovePhaseDto,
  ): Promise<PhaseDetailResponse> {
    return this.transactions.run(async (manager) => {
      const phase = this.approvablePhase(phaseName);
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'stage.approve', access);
      this.access.requireActive(access.project);
      const state = await this.phases.state(manager, access.project, phase);
      this.requireApprovable(state);
      const blocking = await this.blockingNotes(manager, projectId, phase);
      if (blocking > 0) {
        throw new DomainError('conflict', {
          rule: 'RN-APR-04',
          details: { blockingNotes: blocking },
        });
      }

      await manager.query(
        `UPDATE project_phases
            SET approved_at = $5, approved_by = $3, response_action = 'approve',
                response_notes = $4, response_at = $5, response_by = $3
          WHERE project_id = $1 AND phase = $2`,
        [projectId, phase, actor.id, input.notes ?? null, this.clock.now()],
      );
      const installment = this.progress.installmentOf(phase);
      if (installment !== null) {
        await this.releaseInstallment(
          manager,
          access.project.proposalId,
          installment,
        );
      }
      await this.progress.close(manager, access.project, phase);
      if (phase === 'executive') {
        await this.delivery.refresh(manager, access.project);
      }
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'decision',
        `Stage approved (${phase})`,
      );
      await this.audit.record(manager, {
        type: 'project.phase_approved',
        summary: `Stage ${phase} approved`,
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { phase },
      });
      await this.notifier.toLimeira(manager, access.project, 'phase_approved', {
        phase,
      });
      return this.query.detail(manager, access.project, phase);
    });
  }

  /** The client refuses the revision: the client's clock stops until Limeira shares a new one (spec RN-APR-05). */
  requestAdjustments(
    actor: Actor,
    projectId: string,
    phaseName: string,
    input: RequestAdjustmentsDto,
  ): Promise<PhaseDetailResponse> {
    return this.transactions.run(async (manager) => {
      const phase = this.approvablePhase(phaseName);
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'stage.approve', access);
      this.access.requireActive(access.project);
      const state = await this.phases.state(manager, access.project, phase);
      this.requireApprovable(state);
      await manager.query(
        `UPDATE project_phases
            SET response_action = 'refuse', response_notes = $3, response_at = $5, response_by = $4
          WHERE project_id = $1 AND phase = $2`,
        [projectId, phase, input.notes, actor.id, this.clock.now()],
      );
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'decision',
        `Adjustments requested (${phase})`,
      );
      await this.audit.record(manager, {
        type: 'project.adjustments_requested',
        summary: `Adjustments requested on ${phase}`,
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { phase },
      });
      await this.notifier.toLimeira(
        manager,
        access.project,
        'adjustments_requested',
        { phase },
      );
      return this.query.detail(manager, access.project, phase);
    });
  }

  private requireApprovable(state: PhaseState): void {
    switch (state.status) {
      case 'approved':
        throw new DomainError('conflict', { rule: 'RN-APR-04' });
      case 'unavailable':
        throw new DomainError('conflict', {
          rule: state.gated ? 'RN-FIN-05' : 'RN-APR-01',
        });
      case 'adjustments_requested':
        throw new DomainError('conflict', { rule: 'RN-APR-05' });
      case 'available':
        throw new DomainError('conflict', { rule: 'RN-APR-03' });
      case 'in_approval':
        return;
    }
  }

  /** Notes that still stand in the way: any unclosed note of a model stage, or an open or answered note on a sheet (spec 6.4). */
  private async blockingNotes(
    manager: EntityManager,
    projectId: string,
    phase: ApprovalPhase,
  ): Promise<number> {
    const rows: { n: string }[] =
      phase === 'executive'
        ? await manager.query(
            `SELECT count(*) AS n FROM notes
              WHERE project_id = $1 AND phase = 'executive' AND status IN ('open', 'answered')`,
            [projectId],
          )
        : await manager.query(
            `SELECT count(*) AS n FROM notes WHERE project_id = $1 AND phase = $2 AND status <> 'closed'`,
            [projectId, phase],
          );
    return Number(rows[0]?.n ?? '0');
  }

  private async releaseInstallment(
    manager: EntityManager,
    proposalId: string,
    n: number,
  ): Promise<void> {
    const proposal = await manager
      .getRepository(ProposalEntity)
      .findOneByOrFail({ id: proposalId });
    const released: { n: string }[] = await manager.query(
      `SELECT count(*) AS n FROM installments WHERE proposal_id = $1 AND n = $2 AND released_at IS NOT NULL`,
      [proposalId, n],
    );
    if (Number(released[0]?.n ?? '0') === 0) {
      await this.contracting.release(manager, proposal, n);
    }
  }

  private approvablePhase(name: string): ApprovalPhase {
    if (!isApprovalPhase(name) || name === 'preliminary') {
      throw new DomainError('not_found');
    }
    return name;
  }
}
