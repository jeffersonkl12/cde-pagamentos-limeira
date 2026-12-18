import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import {
  Actor,
  Clock,
  PLAN_DISCIPLINES,
  RULES,
  addBusinessDays,
  isModelPhase,
} from '@domain';
import { FilesService } from '@files';
import { ConversionQueue } from '@models';
import type { ModelPhase, Plan } from '@domain';
import {
  ProjectAccessService,
  ProjectLogService,
  ProjectNotifierService,
} from '@projects';
import { CreateRevisionDto } from '../dto/stage-requests.dto';
import {
  PhaseDetailResponse,
  RevisionThumbnailResponse,
} from '../dto/stage-response.dto';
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
    private readonly files: FilesService,
    private readonly conversions: ConversionQueue,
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
      const ifc = input.ifc ?? [];
      this.requireIfcShape(access.project.plan, ifc);
      const created: { id: string }[] = await manager.query(
        `INSERT INTO model_revisions (project_id, phase, code, shared_on, state, for_approval, items, created_by)
         VALUES ($1, $2, $3, $4, 'shared', true, $5::jsonb, $6) RETURNING id`,
        [
          projectId,
          phase,
          code,
          today,
          JSON.stringify(input.items ?? []),
          actor.id,
        ],
      );
      for (const entry of ifc) {
        await this.files.attach(manager, actor, entry.fileId, {
          purpose: 'model',
          projectId,
          linkType: 'model_revision',
          linkId: created[0]?.id ?? '',
          label: entry.discipline,
        });
        // The reader opens the converted model; the IFC is converted in the background (spec phase 7).
        await this.conversions.enqueue(manager, entry.fileId);
        await manager.query(
          `INSERT INTO model_revision_files (revision_id, file_id, discipline) VALUES ($1, $2, $3)`,
          [created[0]?.id, entry.fileId, entry.discipline],
        );
      }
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

  /**
   * Links the thumbnail the reader drew in the browser to a revision. A new one
   * replaces the previous in what is shown; nothing is deleted (spec phase 7).
   */
  setThumbnail(
    actor: Actor,
    projectId: string,
    phaseName: string,
    code: string,
    fileId: string,
  ): Promise<RevisionThumbnailResponse> {
    return this.transactions.run(async (manager) => {
      const phase = this.modelPhase(phaseName);
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'delivery.publish', access);
      this.access.requireActive(access.project);
      const revision: { id: string }[] = await manager.query(
        `SELECT id FROM model_revisions WHERE project_id = $1 AND phase = $2 AND code = $3`,
        [projectId, phase, code],
      );
      const id = revision[0]?.id;
      if (id === undefined) {
        throw new DomainError('not_found');
      }
      await this.files.attach(manager, actor, fileId, {
        purpose: 'thumbnail',
        projectId,
        linkType: 'revision_thumbnail',
        linkId: id,
      });
      const response = new RevisionThumbnailResponse();
      response.revisionCode = code;
      response.fileId = fileId;
      return response;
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
      const approved: { id: string; code: string }[] = await manager.query(
        `SELECT id, code FROM model_revisions
          WHERE project_id = $1 AND phase = $2 AND state = 'shared' AND for_approval
          ORDER BY created_at DESC, code DESC LIMIT 1`,
        [projectId, phase],
      );
      const origin = approved[0]?.code;
      if (origin === undefined || approved[0] === undefined) {
        throw new DomainError('conflict', { rule: 'RN-APR-06' });
      }
      const code = `C${origin.slice(1)}`;
      const created: { id: string }[] = await manager.query(
        `INSERT INTO model_revisions (project_id, phase, code, shared_on, state, for_approval, origin_code, items, created_by)
         SELECT project_id, phase, $3, $4, 'published', false, code, items, $5
           FROM model_revisions WHERE project_id = $1 AND phase = $2 AND code = $6
         RETURNING id`,
        [projectId, phase, code, this.clock.today(), actor.id, origin],
      );
      // C is the approved P under a new name: it carries the same files, never copies of them.
      await manager.query(
        `INSERT INTO model_revision_files (revision_id, file_id, discipline)
         SELECT $1, file_id, discipline FROM model_revision_files WHERE revision_id = $2`,
        [created[0]?.id, approved[0].id],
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
   * Publishing closes stage 1 and opens stage 2 (spec RN-APR-08). Every client file must be approved and every Limeira document delivered.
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
      await this.requirePreliminaryDocuments(manager, projectId);
      await manager.query(
        `UPDATE project_phases SET approved_at = $3, approved_by = $2 WHERE project_id = $1 AND phase = 'preliminary'`,
        [projectId, actor.id, this.clock.now()],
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

  /**
   * The preliminary study goes out only with every client file approved (not
   * pending, not returned) and every Limeira document delivered (spec RN-APR-08).
   */
  private async requirePreliminaryDocuments(
    manager: EntityManager,
    projectId: string,
  ): Promise<void> {
    const rows: { open_client: string; pending_limeira: string }[] =
      await manager.query(
        `SELECT
           count(*) FILTER (WHERE side = 'client' AND review <> 'approved') AS open_client,
           count(*) FILTER (WHERE side = 'limeira' AND pending) AS pending_limeira
         FROM (SELECT DISTINCT ON (code) side, review, pending FROM documents
                WHERE project_id = $1 AND doc_group = 'preliminary' ORDER BY code, rev DESC) latest`,
        [projectId],
      );
    const openClient = Number(rows[0]?.open_client ?? '0');
    const pendingLimeira = Number(rows[0]?.pending_limeira ?? '0');
    if (openClient > 0 || pendingLimeira > 0) {
      throw new DomainError('conflict', {
        rule: 'RN-APR-08',
        details: {
          openClientFiles: openClient,
          pendingDocuments: pendingLimeira,
        },
      });
    }
  }

  /** One IFC per discipline of the plan, no repeats (spec RN-DOC-05). */
  private requireIfcShape(
    plan: Plan,
    ifc: readonly { discipline: string; fileId: string }[],
  ): void {
    const allowed: readonly string[] = PLAN_DISCIPLINES[plan];
    const disciplines = ifc.map((entry) => entry.discipline);
    const files = ifc.map((entry) => entry.fileId);
    if (
      disciplines.some((discipline) => !allowed.includes(discipline)) ||
      new Set(disciplines).size !== disciplines.length ||
      new Set(files).size !== files.length
    ) {
      throw new DomainError('validation_failed', {
        details: { fields: [{ field: 'ifc', rules: ['invalid_disciplines'] }] },
      });
    }
  }

  private modelPhase(name: string): ModelPhase {
    if (!isModelPhase(name)) {
      throw new DomainError('not_found');
    }
    return name;
  }
}
