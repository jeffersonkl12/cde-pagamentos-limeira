import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { APPROVAL_PHASES, Actor, Discipline, approvalDeadline } from '@domain';
import type { ApprovalPhase } from '@domain';
import { ProjectAccessService, ProjectEntity, WaitingService } from '@projects';
import {
  PhaseDetailResponse,
  RevisionFileResponse,
  RevisionResponse,
  SheetResponse,
  SheetSetResponse,
} from '../dto/stage-response.dto';
import { PhasesService } from './phases.service';

interface RevisionRow {
  id: string;
  code: string;
  state: string;
  shared_on: string;
  for_approval: boolean;
  origin_code: string | null;
  items: string[];
}

interface SetRow {
  id: string;
  discipline: Discipline;
  rev: number;
  state: string;
  issued_on: string;
  responsible_name: string;
  declaration: { by: string; at: string; origin: string } | null;
}

/** The read model of the phases of a project. */
@Injectable()
export class StagesQueryService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly phases: PhasesService,
    private readonly waiting: WaitingService,
  ) {}

  async all(actor: Actor, projectId: string): Promise<PhaseDetailResponse[]> {
    const { project } = await this.access.load(actor, projectId);
    const manager = this.dataSource.manager;
    const result: PhaseDetailResponse[] = [];
    for (const phase of APPROVAL_PHASES) {
      result.push(await this.detail(manager, project, phase));
    }
    return result;
  }

  async detail(
    manager: EntityManager,
    project: ProjectEntity,
    phase: ApprovalPhase,
  ): Promise<PhaseDetailResponse> {
    const state = await this.phases.state(manager, project, phase);
    const revisions: RevisionRow[] = await manager.query(
      `SELECT id, code, state, shared_on::text, for_approval, origin_code, items
         FROM model_revisions WHERE project_id = $1 AND phase = $2 ORDER BY created_at, code`,
      [project.id, phase],
    );
    const sets: SetRow[] =
      phase === 'executive'
        ? await manager.query(
            `SELECT id, discipline, rev, state, issued_on::text, responsible_name, declaration
               FROM sheet_sets WHERE project_id = $1 ORDER BY discipline, rev`,
            [project.id],
          )
        : [];
    const revisionFiles: {
      revision_id: string;
      file_id: string;
      discipline: string | null;
      conversion: string | null;
    }[] =
      revisions.length === 0
        ? []
        : await manager.query(
            `SELECT r.revision_id, r.file_id, r.discipline, c.status AS conversion
               FROM model_revision_files r LEFT JOIN model_conversions c ON c.file_id = r.file_id
              WHERE r.revision_id = ANY($1::uuid[]) ORDER BY r.discipline, r.file_id`,
            [revisions.map((revision) => revision.id)],
          );
    // The newest thumbnail of the revision, or of the P it was published from.
    const thumbnailRows: { revision_id: string; file_id: string }[] =
      revisions.length === 0
        ? []
        : await manager.query(
            `SELECT DISTINCT ON (r.id) r.id AS revision_id, f.id AS file_id
               FROM model_revisions r
               JOIN model_revisions o ON o.project_id = r.project_id AND o.phase = r.phase
                                     AND (o.id = r.id OR o.code = r.origin_code)
               JOIN files f ON f.link_type = 'revision_thumbnail' AND f.link_id = o.id::text
                           AND f.status = 'linked' AND f.scan_status IN ('not_required', 'clean')
              WHERE r.id = ANY($1::uuid[])
              ORDER BY r.id, (o.id = r.id) DESC, f.linked_at DESC`,
            [revisions.map((revision) => revision.id)],
          );
    const thumbnails = new Map(
      thumbnailRows.map((row) => [row.revision_id, row.file_id]),
    );
    const sheets: {
      set_id: string;
      code: string;
      title: string;
      file_id: string | null;
    }[] =
      sets.length === 0
        ? []
        : await manager.query(
            `SELECT set_id, code, title, file_id FROM sheets WHERE set_id = ANY($1::uuid[]) ORDER BY code`,
            [sets.map((set) => set.id)],
          );
    const blocking = await this.blockingNotes(manager, project.id, phase);
    const limeiraWait =
      state.approvalDueOn === null
        ? 0
        : await this.waiting.limeiraWait(manager, project, phase);
    const sharedOn = state.approvalDueOn === null ? null : state.approvalDueOn;

    const response = new PhaseDetailResponse();
    response.phase = phase;
    response.status = state.status;
    response.approvedAt = state.approvedAt?.toISOString() ?? null;
    response.approvalBaseDueOn = sharedOn;
    response.approvalDueOn =
      sharedOn === null ? null : approvalDeadline(sharedOn, 0, limeiraWait);
    response.adjustments =
      state.adjustments === null
        ? null
        : {
            notes: state.adjustments.notes,
            at: state.adjustments.at.toISOString(),
          };
    response.blockingNotes = blocking;
    response.revisions = revisions.map((row) => {
      const item = new RevisionResponse();
      item.code = row.code;
      item.state = row.state;
      item.sharedOn = row.shared_on;
      item.forApproval = row.for_approval;
      item.originCode = row.origin_code;
      item.items = row.items;
      item.files = revisionFiles
        .filter((file) => file.revision_id === row.id)
        .map((file) => {
          const entry = new RevisionFileResponse();
          entry.discipline = file.discipline;
          entry.fileId = file.file_id;
          entry.conversion = file.conversion;
          return entry;
        });
      item.thumbnailFileId = thumbnails.get(row.id) ?? null;
      return item;
    });
    response.sets = sets.map((row) => {
      const item = new SheetSetResponse();
      item.discipline = row.discipline;
      item.rev = row.rev;
      item.state = row.state;
      item.issuedOn = row.issued_on;
      item.responsibleName = row.responsible_name;
      item.declaration = row.declaration;
      item.sheets = sheets
        .filter((sheet) => sheet.set_id === row.id)
        .map((sheet) => {
          const entry = new SheetResponse();
          entry.code = sheet.code;
          entry.title = sheet.title;
          entry.fileId = sheet.file_id;
          return entry;
        });
      return item;
    });
    return response;
  }

  /** Notes that stand in the way of the approval of the phase (spec RN-APR-04, 6.4). */
  private async blockingNotes(
    manager: EntityManager,
    projectId: string,
    phase: ApprovalPhase,
  ): Promise<number> {
    if (phase === 'preliminary') {
      return 0;
    }
    const rows: { n: string }[] =
      phase === 'executive'
        ? await manager.query(
            `SELECT count(*) AS n FROM notes WHERE project_id = $1 AND phase = 'executive' AND status IN ('open', 'answered')`,
            [projectId],
          )
        : await manager.query(
            `SELECT count(*) AS n FROM notes WHERE project_id = $1 AND phase = $2 AND status <> 'closed'`,
            [projectId, phase],
          );
    return Number(rows[0]?.n ?? '0');
  }
}
