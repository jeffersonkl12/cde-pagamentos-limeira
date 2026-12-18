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
  addBusinessDays,
  clientRequestCode,
  isDocumentCode,
  limeiraDocumentCode,
} from '@domain';
import { FILE_COLUMNS, FileRow, FilesService, presentFile } from '@files';
import {
  DeliveryService,
  ProjectAccess,
  ProjectAccessService,
  ProjectLogService,
  ProjectNotifierService,
} from '@projects';
import {
  ConferDocumentDto,
  CreateDocumentDto,
  DocumentFilesDto,
} from '../dto/document-requests.dto';
import { DocumentResponse } from '../dto/document-response.dto';

interface DocumentRow {
  id: string;
  code: string;
  name: string;
  doc_group: string;
  category: string | null;
  rev: number;
  side: string;
  pending: boolean;
  delivered_on: string | null;
  author_name: string | null;
  author_registration: string | null;
  review: string;
  review_due_on: string | null;
  return_reason: string | null;
  created_at: Date;
}

const DOCUMENT_COLUMNS = `id, code, name, doc_group, category, rev, side, pending, delivered_on::text,
  author_name, author_registration, review, review_due_on::text, return_reason, created_at`;

function invalid(field: string, rule: string): DomainError {
  return new DomainError('validation_failed', {
    details: { fields: [{ field, rules: [rule] }] },
  });
}

/**
 * Project documents: the briefing, the client's requested files (`REQ-nn`),
 * Limeira's study documents and the complementary ones (spec RN-APR-08,
 * RN-APR-09, RN-DOC-07, RN-DOC-08). A new delivery is a new revision, never an
 * overwrite (RN-DOC-10).
 */
@Injectable()
export class DocumentsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly files: FilesService,
    private readonly projectLog: ProjectLogService,
    private readonly notifier: ProjectNotifierService,
    private readonly audit: AuditService,
    private readonly delivery: DeliveryService,
    private readonly clock: Clock,
  ) {}

  async list(actor: Actor, projectId: string): Promise<DocumentResponse[]> {
    await this.access.load(actor, projectId);
    const manager = this.dataSource.manager;
    const rows: DocumentRow[] = await manager.query(
      `SELECT ${DOCUMENT_COLUMNS} FROM documents WHERE project_id = $1 ORDER BY code, rev`,
      [projectId],
    );
    return this.present(manager, rows);
  }

  create(
    actor: Actor,
    projectId: string,
    input: CreateDocumentDto,
  ): Promise<DocumentResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'document.write', access);
      this.access.requireActive(access.project);
      const fileIds = input.fileIds ?? [];
      const spec =
        actor.side === 'client'
          ? await this.clientSpec(manager, projectId, input)
          : await this.limeiraSpec(manager, projectId, input);
      if (actor.side === 'client' && fileIds.length === 0) {
        throw invalid('fileIds', 'required');
      }
      const delivered = fileIds.length > 0;
      const author = delivered ? await this.author(manager, actor) : null;
      const today = this.clock.today();
      const created: { id: string }[] = await manager.query(
        `INSERT INTO documents (project_id, doc_group, category, code, name, rev, side, pending, delivered_on,
                                author_id, author_name, author_registration, review, review_due_on, created_by)
         VALUES ($1, $2, $3, $4, $5, 1, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
        [
          projectId,
          spec.group,
          spec.category,
          spec.code,
          input.name,
          actor.side,
          !delivered,
          delivered ? today : null,
          delivered ? actor.id : null,
          author?.name ?? null,
          author?.registration ?? null,
          actor.side === 'client' ? 'pending' : 'none',
          actor.side === 'client' ? this.reviewDue() : null,
          actor.id,
        ],
      );
      const id = created[0]?.id ?? '';
      await this.link(manager, actor, projectId, id, fileIds);
      await this.afterWrite(
        manager,
        actor,
        access,
        spec.code,
        id,
        delivered,
        'document.created',
      );
      return this.one(manager, id);
    });
  }

  addFiles(
    actor: Actor,
    projectId: string,
    code: string,
    input: DocumentFilesDto,
  ): Promise<DocumentResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'document.write', access);
      this.access.requireActive(access.project);
      const latest = await this.latest(manager, projectId, code);
      if (latest.side !== actor.side) {
        throw new DomainError('forbidden');
      }
      if (actor.side === 'client') {
        if (latest.review !== 'returned') {
          throw new DomainError('conflict', { rule: 'RN-APR-09' });
        }
        await this.requirePreliminaryOpen(manager, projectId);
      }
      const author = await this.author(manager, actor);
      const today = this.clock.today();
      let id = latest.id;
      if (latest.pending) {
        await manager.query(
          `UPDATE documents SET pending = false, delivered_on = $2, author_id = $3, author_name = $4, author_registration = $5
            WHERE id = $1`,
          [id, today, actor.id, author.name, author.registration],
        );
      } else {
        const created: { id: string }[] = await manager.query(
          `INSERT INTO documents (project_id, doc_group, category, code, name, rev, side, pending, delivered_on,
                                  author_id, author_name, author_registration, review, review_due_on, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8, $9, $10, $11, $12, $13, $9) RETURNING id`,
          [
            projectId,
            latest.doc_group,
            latest.category,
            latest.code,
            latest.name,
            latest.rev + 1,
            latest.side,
            today,
            actor.id,
            author.name,
            author.registration,
            actor.side === 'client' ? 'pending' : 'none',
            actor.side === 'client' ? this.reviewDue() : null,
          ],
        );
        id = created[0]?.id ?? '';
      }
      await this.link(manager, actor, projectId, id, input.fileIds);
      await this.afterWrite(
        manager,
        actor,
        access,
        code,
        id,
        true,
        'document.delivered',
      );
      return this.one(manager, id);
    });
  }

  confer(
    actor: Actor,
    projectId: string,
    code: string,
    input: ConferDocumentDto,
  ): Promise<DocumentResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'document.confer', access);
      this.access.requireActive(access.project);
      const latest = await this.latest(manager, projectId, code);
      if (latest.side !== 'client' || latest.review !== 'pending') {
        throw new DomainError('conflict', { rule: 'RN-APR-09' });
      }
      const reason = input.reason?.trim() ?? '';
      if (!input.approved && reason === '') {
        throw invalid('reason', 'required');
      }
      await manager.query(
        `UPDATE documents SET review = $2, return_reason = $3, reviewed_at = $5, reviewed_by = $4 WHERE id = $1`,
        [
          latest.id,
          input.approved ? 'approved' : 'returned',
          input.approved ? null : reason,
          actor.id,
          this.clock.now(),
        ],
      );
      const verdict = input.approved ? 'approved' : 'returned';
      await this.projectLog.record(
        manager,
        projectId,
        actor,
        'file',
        `Document ${code} ${verdict}`,
      );
      await this.audit.record(manager, {
        type: 'document.conferred',
        summary: `Document ${code} ${verdict}`,
        entity: 'document',
        entityId: latest.id,
        clientId: access.project.clientId,
        details: { projectId, verdict },
      });
      await this.notifier.toClient(
        manager,
        access.project,
        `document_${verdict}`,
        { code },
      );
      return this.one(manager, latest.id);
    });
  }

  private async limeiraSpec(
    manager: EntityManager,
    projectId: string,
    input: CreateDocumentDto,
  ): Promise<{ group: string; category: string | null; code: string }> {
    const group = input.group ?? 'preliminary';
    if ((group === 'complementary') !== (input.category !== undefined)) {
      throw invalid('category', 'required_for_complementary_only');
    }
    if (group === 'preliminary') {
      await this.requirePreliminaryOpen(manager, projectId);
    }
    let code = input.code;
    if (code === undefined) {
      code = await this.nextLimeiraCode(manager, projectId);
    } else if (!isDocumentCode(code, projectId)) {
      throw invalid('code', 'invalid_code');
    }
    const taken: { n: string }[] = await manager.query(
      `SELECT count(*) AS n FROM documents WHERE project_id = $1 AND code = $2`,
      [projectId, code],
    );
    if (Number(taken[0]?.n ?? '0') > 0) {
      throw new DomainError('conflict', {
        rule: 'RN-DOC-05',
        details: { fields: [{ field: 'code', rules: ['taken'] }] },
      });
    }
    return { group, category: input.category ?? null, code };
  }

  private async clientSpec(
    manager: EntityManager,
    projectId: string,
    input: CreateDocumentDto,
  ): Promise<{ group: string; category: string | null; code: string }> {
    if (
      (input.group !== undefined && input.group !== 'preliminary') ||
      input.category !== undefined
    ) {
      throw invalid('group', 'client_sends_preliminary_only');
    }
    if (input.code !== undefined) {
      throw invalid('code', 'generated_by_the_server');
    }
    await this.requirePreliminaryOpen(manager, projectId);
    const next: { n: number }[] = await manager.query(
      `SELECT coalesce(max(substring(code FROM 5)::int), 0) + 1 AS n FROM documents
        WHERE project_id = $1 AND code ~ '^REQ-[0-9]+$'`,
      [projectId],
    );
    return {
      group: 'preliminary',
      category: null,
      code: clientRequestCode(next[0]?.n ?? 1),
    };
  }

  private async nextLimeiraCode(
    manager: EntityManager,
    projectId: string,
  ): Promise<string> {
    const prefix = limeiraDocumentCode(projectId, 0).slice(0, -4);
    const next: { n: number }[] = await manager.query(
      `SELECT coalesce(max(right(code, 4)::int), 0) + 1 AS n FROM documents
        WHERE project_id = $1 AND left(code, $3) = $2 AND right(code, 4) ~ '^[0-9]{4}$'`,
      [projectId, prefix, prefix.length],
    );
    return limeiraDocumentCode(projectId, next[0]?.n ?? 1);
  }

  /** The preliminary study takes documents until Limeira publishes it (spec RN-APR-08). */
  private async requirePreliminaryOpen(
    manager: EntityManager,
    projectId: string,
  ): Promise<void> {
    const rows: { approved_at: Date | null }[] = await manager.query(
      `SELECT approved_at FROM project_phases WHERE project_id = $1 AND phase = 'preliminary'`,
      [projectId],
    );
    if (rows[0]?.approved_at != null) {
      throw new DomainError('conflict', { rule: 'RN-APR-08' });
    }
  }

  private reviewDue(): string {
    return addBusinessDays(
      this.clock.today(),
      RULES.documentReviewBusinessDays,
    );
  }

  private async author(
    manager: EntityManager,
    actor: Actor,
  ): Promise<{ name: string; registration: string | null }> {
    const rows: { name: string; professional_registration: string | null }[] =
      await manager.query(
        `SELECT name, professional_registration FROM users WHERE id = $1`,
        [actor.id],
      );
    return {
      name: rows[0]?.name ?? '',
      registration: rows[0]?.professional_registration ?? null,
    };
  }

  private async latest(
    manager: EntityManager,
    projectId: string,
    code: string,
  ): Promise<DocumentRow & { doc_group: string }> {
    const rows: (DocumentRow & { doc_group: string })[] = await manager.query(
      `SELECT ${DOCUMENT_COLUMNS} FROM documents WHERE project_id = $1 AND code = $2 ORDER BY rev DESC LIMIT 1`,
      [projectId, code],
    );
    const row = rows[0];
    if (row === undefined) {
      throw new DomainError('not_found');
    }
    return row;
  }

  private async link(
    manager: EntityManager,
    actor: Actor,
    projectId: string,
    documentId: string,
    fileIds: readonly string[],
  ): Promise<void> {
    const linked = await this.files.attachAll(manager, actor, fileIds, {
      purpose: 'document',
      projectId,
      linkType: 'document',
      linkId: documentId,
    });
    for (const file of linked) {
      await manager.query(
        `INSERT INTO document_files (document_id, file_id) VALUES ($1, $2)`,
        [documentId, file.id],
      );
    }
  }

  private async afterWrite(
    manager: EntityManager,
    actor: Actor,
    access: ProjectAccess,
    code: string,
    id: string,
    delivered: boolean,
    auditType: string,
  ): Promise<void> {
    const summary = `Document ${code} ${delivered ? 'delivered' : 'registered'}`;
    await this.projectLog.record(
      manager,
      access.project.id,
      actor,
      'upload',
      summary,
    );
    await this.audit.record(manager, {
      type: auditType,
      summary,
      entity: 'document',
      entityId: id,
      clientId: access.project.clientId,
      details: { projectId: access.project.id, code },
    });
    if (!delivered) {
      return;
    }
    await this.delivery.refresh(manager, access.project);
    if (actor.side === 'client') {
      await this.notifier.toLimeira(
        manager,
        access.project,
        'document_uploaded',
        { code },
      );
    } else {
      await this.notifier.toClient(
        manager,
        access.project,
        'document_delivered',
        { code },
      );
    }
  }

  private async one(
    manager: EntityManager,
    id: string,
  ): Promise<DocumentResponse> {
    const rows: DocumentRow[] = await manager.query(
      `SELECT ${DOCUMENT_COLUMNS} FROM documents WHERE id = $1`,
      [id],
    );
    const [response] = await this.present(manager, rows);
    if (response === undefined) {
      throw new DomainError('internal_error');
    }
    return response;
  }

  private async present(
    manager: EntityManager,
    rows: readonly DocumentRow[],
  ): Promise<DocumentResponse[]> {
    const ids = rows.map((row) => row.id);
    const fileRows: (FileRow & { document_id: string })[] =
      ids.length === 0
        ? []
        : await manager.query(
            `SELECT df.document_id, ${FILE_COLUMNS.split(', ')
              .map((column) => `f.${column.trim()}`)
              .join(', ')}
               FROM document_files df JOIN files f ON f.id = df.file_id
              WHERE df.document_id = ANY($1) ORDER BY f.uploaded_at, f.name`,
            [ids],
          );
    return rows.map((row) => {
      const response = new DocumentResponse();
      response.id = row.id;
      response.code = row.code;
      response.name = row.name;
      response.group = row.doc_group;
      response.category = row.category;
      response.rev = row.rev;
      response.side = row.side;
      response.pending = row.pending;
      response.deliveredOn = row.delivered_on;
      response.author =
        row.author_name === null
          ? null
          : { name: row.author_name, registration: row.author_registration };
      response.review = row.review;
      response.reviewDueOn = row.review_due_on;
      response.returnReason = row.return_reason;
      response.files = fileRows
        .filter((file) => file.document_id === row.id)
        .map((file) => presentFile(file));
      response.createdAt = row.created_at.toISOString();
      return response;
    });
  }
}
