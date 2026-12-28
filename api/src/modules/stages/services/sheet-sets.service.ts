import { Injectable } from '@nestjs/common';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import {
  Actor,
  Clock,
  Discipline,
  PLAN_DISCIPLINES,
  RULES,
  addBusinessDays,
  parseSheetFileName,
  sheetRevisionCode,
} from '@domain';
import { FilesService } from '@files';
import {
  DeliveryService,
  ProjectAccessService,
  ProjectEntity,
  ProjectLogService,
  ProjectNotifierService,
} from '@projects';
import {
  CreateSheetSetDto,
  PublishA2Dto,
  StampedSheetDto,
} from '../dto/stage-requests.dto';
import { PhaseDetailResponse } from '../dto/stage-response.dto';
import { PhasesService } from './phases.service';
import { StagesQueryService } from './stages-query.service';

interface ApprovedSheet {
  readonly code: string;
  readonly title: string;
  readonly file_id: string | null;
}

/** Sets of sheets of the executive stage: S3 for analysis, then A2 for the works (spec RN-APR-07). */
@Injectable()
export class SheetSetsService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly phases: PhasesService,
    private readonly query: StagesQueryService,
    private readonly projectLog: ProjectLogService,
    private readonly notifier: ProjectNotifierService,
    private readonly audit: AuditService,
    private readonly delivery: DeliveryService,
    private readonly files: FilesService,
    private readonly clock: Clock,
  ) {}

  /** A new revision of the sheets of one discipline, sent for analysis. It restarts the client's deadline. */
  createSet(
    actor: Actor,
    projectId: string,
    input: CreateSheetSetDto,
  ): Promise<PhaseDetailResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'delivery.publish', access);
      this.access.requireActive(access.project);
      this.phases.requireOpen(
        await this.phases.state(manager, access.project, 'executive'),
      );
      this.requireDiscipline(access.project, input.discipline);
      const codes = input.sheets.map((sheet) => sheet.code);
      if (new Set(codes).size !== codes.length) {
        throw new DomainError('validation_failed', {
          details: { fields: [{ field: 'sheets', rules: ['duplicate_code'] }] },
        });
      }

      const last: { rev: number | null }[] = await manager.query(
        `SELECT max(rev) AS rev FROM sheet_sets WHERE project_id = $1 AND discipline = $2`,
        [projectId, input.discipline],
      );
      const rev = (last[0]?.rev ?? 0) + 1;
      const author: {
        name: string;
        professional_registration: string | null;
      }[] = await manager.query(
        `SELECT name, professional_registration FROM users WHERE id = $1`,
        [actor.id],
      );
      const created: { id: string }[] = await manager.query(
        `INSERT INTO sheet_sets (project_id, discipline, rev, state, issued_on, responsible_name, responsible_registration, created_by)
         VALUES ($1, $2, $3, 'S3', $4, $5, $6, $7) RETURNING id`,
        [
          projectId,
          input.discipline,
          rev,
          this.clock.today(),
          author[0]?.name ?? '',
          author[0]?.professional_registration ?? null,
          actor.id,
        ],
      );
      const setId = created[0]?.id;
      for (const sheet of input.sheets) {
        await manager.query(
          `INSERT INTO sheets (set_id, code, title, file_id) VALUES ($1, $2, $3, $4)`,
          [setId, sheet.code, sheet.title, sheet.fileId ?? null],
        );
        if (sheet.fileId !== undefined) {
          const linked = await this.files.attach(manager, actor, sheet.fileId, {
            purpose: 'sheet',
            projectId,
            linkType: 'sheet',
            linkId: `${setId}/${sheet.code}`,
          });
          this.requireStandardName(
            linked.name,
            input.discipline,
            sheetRevisionCode(rev, false),
          );
        }
      }
      await manager.query(
        `UPDATE project_phases
            SET approval_due_on = $2, response_action = NULL, response_notes = NULL, response_at = NULL, response_by = NULL
          WHERE project_id = $1 AND phase = 'executive'`,
        [
          projectId,
          addBusinessDays(this.clock.today(), RULES.approvalBusinessDays),
        ],
      );
      await manager.query(
        `UPDATE notes SET status = 'addressed', addressed_in_revision = $3
          WHERE project_id = $1 AND phase = 'executive' AND status = 'sent' AND sheet_code = ANY($2::text[])`,
        [projectId, codes, `${input.discipline}-${rev}`],
      );
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'publication',
        `Sheets of ${input.discipline} shared (rev ${rev}, S3)`,
      );
      await this.audit.record(manager, {
        type: 'project.sheets_shared',
        summary: `Sheets of ${input.discipline} shared`,
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { discipline: input.discipline, rev },
      });
      await this.notifier.toClient(manager, access.project, 'sheets_shared', {
        discipline: input.discipline,
        rev,
      });
      return this.query.detail(manager, access.project, 'executive');
    });
  }

  /**
   * Publishes A2 after the executive stage is approved: the same sheets, each
   * with its stamped PDF, and the declaration that only the stamp changed (spec RN-APR-07).
   */
  publishA2(
    actor: Actor,
    projectId: string,
    discipline: string,
    input: PublishA2Dto,
  ): Promise<PhaseDetailResponse> {
    return this.transactions.run(async (manager) => {
      if (!input.onlyStampChanged) {
        throw new DomainError('validation_failed', {
          details: {
            fields: [
              { field: 'onlyStampChanged', rules: ['declaration_required'] },
            ],
          },
        });
      }
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'delivery.publish', access);
      this.access.requireActive(access.project);
      const state = await this.phases.state(
        manager,
        access.project,
        'executive',
      );
      if (state.status !== 'approved') {
        throw new DomainError('conflict', { rule: 'RN-APR-07' });
      }
      const target = this.requireDiscipline(access.project, discipline);
      const latest: { id: string; rev: number; state: string }[] =
        await manager.query(
          `SELECT id, rev, state FROM sheet_sets WHERE project_id = $1 AND discipline = $2 ORDER BY rev DESC LIMIT 1`,
          [projectId, target],
        );
      const approved = latest[0];
      if (approved === undefined || approved.state !== 'S3') {
        throw new DomainError('conflict', { rule: 'RN-APR-07' });
      }
      const sheets: ApprovedSheet[] = await manager.query(
        `SELECT code, title, file_id FROM sheets WHERE set_id = $1 ORDER BY code`,
        [approved.id],
      );
      const stamped = this.stampedFiles(sheets, input.sheets);
      const declaration = {
        by: actor.id,
        at: this.clock.now().toISOString(),
        origin: `rev ${approved.rev}`,
      };
      const author: {
        name: string;
        professional_registration: string | null;
      }[] = await manager.query(
        `SELECT name, professional_registration FROM users WHERE id = $1`,
        [actor.id],
      );
      const created: { id: string }[] = await manager.query(
        `INSERT INTO sheet_sets (project_id, discipline, rev, state, issued_on, responsible_name, responsible_registration, declaration, created_by)
         VALUES ($1, $2, $3, 'A2', $4, $5, $6, $7::jsonb, $8) RETURNING id`,
        [
          projectId,
          target,
          approved.rev + 1,
          this.clock.today(),
          author[0]?.name ?? '',
          author[0]?.professional_registration ?? null,
          JSON.stringify(declaration),
          actor.id,
        ],
      );
      const setId = created[0]?.id;
      for (const sheet of sheets) {
        const fileId = stamped.get(sheet.code) ?? null;
        await manager.query(
          `INSERT INTO sheets (set_id, code, title, file_id) VALUES ($1, $2, $3, $4)`,
          [setId, sheet.code, sheet.title, fileId],
        );
        if (fileId !== null) {
          const linked = await this.files.attach(manager, actor, fileId, {
            purpose: 'sheet',
            projectId,
            linkType: 'sheet',
            linkId: `${setId}/${sheet.code}`,
          });
          this.requireStandardName(
            linked.name,
            target,
            sheetRevisionCode(approved.rev + 1, true),
          );
        }
      }
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'publication',
        `Sheets of ${target} released for the works (A2)`,
      );
      await this.delivery.refresh(manager, access.project);
      await this.audit.record(manager, {
        type: 'project.sheets_released',
        summary: `Sheets of ${target} released (A2)`,
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: { discipline: target, origin: declaration.origin },
      });
      await this.notifier.toClient(manager, access.project, 'sheets_released', {
        discipline: target,
      });
      return this.query.detail(manager, access.project, 'executive');
    });
  }

  /**
   * The stamped PDF of each approved sheet, by code: all of them and nothing
   * else (spec RN-APR-07). A set that never had files has none to replace.
   */
  private stampedFiles(
    approved: readonly ApprovedSheet[],
    sent: readonly StampedSheetDto[] | undefined,
  ): ReadonlyMap<string, string> {
    if (sent === undefined && approved.every((sheet) => !sheet.file_id)) {
      return new Map();
    }
    const files = new Map(sent?.map((sheet) => [sheet.code, sheet.fileId]));
    const sameSheets =
      sent?.length === approved.length &&
      approved.every((sheet) => files.has(sheet.code));
    if (!sameSheets) {
      throw new DomainError('validation_failed', {
        details: { fields: [{ field: 'sheets', rules: ['same_sheets'] }] },
      });
    }
    return files;
  }

  /** The file name says discipline and revision; they must be the ones of the set (spec RN-DOC-05). */
  private requireStandardName(
    name: string,
    discipline: string,
    revision: string,
  ): void {
    const parsed = parseSheetFileName(name);
    if (
      parsed === null ||
      parsed.discipline !== discipline ||
      parsed.revision !== revision
    ) {
      throw new DomainError('validation_failed', {
        details: { fields: [{ field: 'sheets', rules: ['invalid_name'] }] },
      });
    }
  }

  private requireDiscipline(
    project: ProjectEntity,
    discipline: string,
  ): Discipline {
    const found = PLAN_DISCIPLINES[project.plan].find(
      (candidate) => candidate === discipline,
    );
    if (found === undefined) {
      throw new DomainError('validation_failed', {
        details: { fields: [{ field: 'discipline', rules: ['not_in_plan'] }] },
      });
    }
    return found;
  }
}
