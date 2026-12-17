import { Injectable } from '@nestjs/common';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import { Actor, Clock, RULES, addBusinessDays, isModelPhase } from '@domain';
import type { ModelPhase } from '@domain';
import {
  ProjectAccessService,
  ProjectLogService,
  ProjectNotifierService,
} from '@projects';
import { CreateRevisionDto } from '../dto/stage-requests.dto';
import { PhaseDetailResponse } from '../dto/stage-response.dto';
import { PhasesService } from './phases.service';
import { StageProgressService } from './stage-progress.service';
import { StagesQueryService } from './stages-query.service';

const CODE_DIGITS = 2;

/** Revisions P and C of the model, and the publication of the preliminary study (spec RN-APR-02, RN-APR-06, RN-APR-08). */
@Injectable()
export class RevisionsService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly phases: PhasesService,
    private readonly progress: StageProgressService,
    private readonly query: StagesQueryService,
    private readonly projectLog: ProjectLogService,
    private readonly notifier: ProjectNotifierService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /**
   * Shares a new revision P, always for the client's approval. It closes the
   * previous request for adjustments, restarts the client's deadline and turns
   * the notes waiting for it into "addressed" (spec RN-APR-02). Nothing is deleted.
   */
  createRevision(
    actor: Actor,
    projectId: string,
    phaseName: string,
    input: CreateRevisionDto,
  ): Promise<PhaseDetailResponse> {
    return this.transactions.run(async (manager) => {
      const phase = this.modelPhase(phaseName);
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'delivery.publish', access);
      this.access.requireActive(access.project);
      this.phases.requireOpen(
        await this.phases.state(manager, access.project, phase),
      );

      const count: { n: string }[] = await manager.query(
        `SELECT count(*) AS n FROM model_revisions WHERE project_id = $1 AND phase = $2 AND code LIKE 'P%'`,
        [projectId, phase],
      );
      const code = `P${String(Number(count[0]?.n ?? '0') + 1).padStart(CODE_DIGITS, '0')}`;
      const today = this.clock.today();
      await manager.query(
        `INSERT INTO model_revisions (project_id, phase, code, shared_on, state, for_approval, items, created_by)
         VALUES ($1, $2, $3, $4, 'shared', true, $5::jsonb, $6)`,
        [
          projectId,
          phase,
          code,
          today,
          JSON.stringify(input.items ?? []),
          actor.id,
        ],
      );
      await manager.query(
        `UPDATE project_phases
            SET approval_due_on = $3, response_action = NULL, response_notes = NULL, response_at = NULL, response_by = NULL
          WHERE project_id = $1 AND phase = $2`,
        [projectId, phase, addBusinessDays(today, RULES.approvalBusinessDays)],
      );
      await manager.query(
        `UPDATE notes SET status = 'addressed', addressed_in_revision = $3
          WHERE project_id = $1 AND phase = $2 AND status = 'sent'`,
        [projectId, phase, code],
      );
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'publication',
        `Revision ${code} shared (${phase})`,
      );
      await this.audit.record(manager, {
        type: 'project.revision_shared',
        summary: `Revision ${code} shared`,
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { phase, code },
      });
      await this.notifier.toClient(manager, access.project, 'revision_shared', {
        phase,
        code,
      });
      return this.query.detail(manager, access.project, phase);
    });
  }

  /** Publishes C: the approved P under a new name, with the same items (spec RN-APR-06). */
  publishC(
    actor: Actor,
    projectId: string,
    phaseName: string,
  ): Promise<PhaseDetailResponse> {
    return this.transactions.run(async (manager) => {
      const phase = this.modelPhase(phaseName);
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'delivery.publish', access);
      this.access.requireActive(access.project);
      const state = await this.phases.state(manager, access.project, phase);
      if (state.status !== 'approved') {
        throw new DomainError('conflict', { rule: 'RN-APR-06' });
      }
      const published: { n: string }[] = await manager.query(
        `SELECT count(*) AS n FROM model_revisions WHERE project_id = $1 AND phase = $2 AND state = 'published'`,
        [projectId, phase],
      );
      if (Number(published[0]?.n ?? '0') > 0) {
        throw new DomainError('conflict', { rule: 'RN-APR-06' });
      }
      const approved: { code: string }[] = await manager.query(
        `SELECT code FROM model_revisions
          WHERE project_id = $1 AND phase = $2 AND state = 'shared' AND for_approval
          ORDER BY created_at DESC, code DESC LIMIT 1`,
        [projectId, phase],
      );
      const origin = approved[0]?.code;
      if (origin === undefined) {
        throw new DomainError('conflict', { rule: 'RN-APR-06' });
      }
      const code = `C${origin.slice(1)}`;
      await manager.query(
        `INSERT INTO model_revisions (project_id, phase, code, shared_on, state, for_approval, origin_code, items, created_by)
         SELECT project_id, phase, $3, $4, 'published', false, code, items, $5
           FROM model_revisions WHERE project_id = $1 AND phase = $2 AND code = $6`,
        [projectId, phase, code, this.clock.today(), actor.id, origin],
      );
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'publication',
        `Version ${code} published (${phase})`,
      );
      await this.audit.record(manager, {
        type: 'project.version_published',
        summary: `Version ${code} published`,
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { phase, code, origin },
      });
      await this.notifier.toClient(
        manager,
        access.project,
        'version_published',
        { phase, code },
      );
      return this.query.detail(manager, access.project, phase);
    });
  }

  /**
   * Limeira publishes the preliminary study; the client does not approve it.
   * Publishing closes stage 1 and opens stage 2 (spec RN-APR-08). The check
   * that every file is delivered waits for the files phase.
   */
  publishPreliminary(
    actor: Actor,
    projectId: string,
  ): Promise<PhaseDetailResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'delivery.publish', access);
      this.access.requireActive(access.project);
      const state = await this.phases.state(
        manager,
        access.project,
        'preliminary',
      );
      if (state.status === 'approved') {
        throw new DomainError('conflict', { rule: 'RN-APR-08' });
      }
      await manager.query(
        `UPDATE project_phases SET approved_at = now(), approved_by = $2 WHERE project_id = $1 AND phase = 'preliminary'`,
        [projectId, actor.id],
      );
      await this.progress.close(manager, access.project, 'preliminary');
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'publication',
        'Preliminary study published',
      );
      await this.audit.record(manager, {
        type: 'project.preliminary_published',
        summary: 'Preliminary study published',
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
      });
      await this.notifier.toClient(
        manager,
        access.project,
        'preliminary_published',
      );
      return this.query.detail(manager, access.project, 'preliminary');
    });
  }

  private modelPhase(name: string): ModelPhase {
    if (!isModelPhase(name)) {
      throw new DomainError('not_found');
    }
    return name;
  }
}
