import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Response } from 'express';
import { pipeline } from 'node:stream/promises';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { ZipFile } from 'yazl';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import {
  Actor,
  DISCIPLINES,
  FOLDER_SECTIONS,
  FolderEntry,
  FolderFile,
  can,
  layoutFolder,
  manifestLines,
  toWindowsText,
} from '@domain';
import { FileStorage } from '@files';
import {
  ProjectAccess,
  ProjectAccessService,
  ProjectLogService,
} from '@projects';

interface StoredRow {
  id: string;
  name: string;
  purpose: string;
  size: string;
  sha256: string;
  linked_on: string;
  storage_key: string;
}

interface Source {
  readonly entry: FolderEntry;
  readonly key: string;
}

/** `P0n` is a set sent for analysis; `C0n` the one released for the works from P0n. */
const REVISION_PATTERN = /^([PC])(\d{2})$/;
const LINKED_ON = `to_char(f.linked_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')`;
/** A file in quarantine or infected is never handed out, not even inside a zip (spec D-12). */
const DELIVERABLE = `f.status = 'linked' AND f.scan_status IN ('not_required', 'clean') AND f.purpose <> 'thumbnail'`;

function invalid(field: string, rule: string): DomainError {
  return new DomainError('validation_failed', {
    details: { fields: [{ field, rules: [rule] }] },
  });
}

/**
 * The two zip downloads of a project, generated as a stream: neither the zip
 * nor any file in it is held whole in memory (spec RN-DOC-05, RN-DOC-06).
 */
@Injectable()
export class ProjectExportService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly storage: FileStorage,
    private readonly projectLog: ProjectLogService,
    private readonly audit: AuditService,
  ) {}

  /** `GET …/set?disc=EST&rev=P02`: the sheets of one discipline and revision, nothing else (spec RN-DOC-05). */
  async serveSet(
    actor: Actor,
    projectId: string,
    discipline: string,
    revision: string,
    response: Response,
  ): Promise<void> {
    const access = await this.access.load(actor, projectId);
    const revisionMatch = REVISION_PATTERN.exec(revision);
    if (!DISCIPLINES.some((item) => item === discipline)) {
      throw invalid('disc', 'unknown_discipline');
    }
    if (revisionMatch === null) {
      throw invalid('rev', 'invalid_revision');
    }
    const [, letter, number] = revisionMatch;
    const released = letter === 'C';
    const rows: StoredRow[] = await this.dataSource.query(
      `SELECT f.id, f.name, f.purpose, f.size, f.sha256, ${LINKED_ON} AS linked_on, f.storage_key
         FROM sheet_sets s
         JOIN sheets h ON h.set_id = s.id
         JOIN files f ON f.id = h.file_id
        WHERE s.project_id = $1 AND s.discipline = $2 AND s.rev = $3 AND s.state = $4 AND ${DELIVERABLE}
        ORDER BY h.code`,
      [
        projectId,
        discipline,
        Number(number) + (released ? 1 : 0),
        released ? 'A2' : 'S3',
      ],
    );
    if (rows.length === 0) {
      throw new DomainError('not_found');
    }
    const zip = new ZipFile();
    for (const row of rows) {
      this.addFile(zip, row.name, row.storage_key);
    }
    zip.end();
    await this.record(
      access,
      actor,
      'project.set_downloaded',
      `Set ${discipline} ${revision} downloaded`,
      { discipline, revision, files: rows.length },
    );
    await this.send(
      response,
      zip,
      `${projectId}_${discipline}_${revision}.zip`,
    );
  }

  /** `GET …/folder`: the whole project in one zip with the record and a manifest (spec RN-DOC-06). */
  async serveFolder(
    actor: Actor,
    projectId: string,
    response: Response,
  ): Promise<void> {
    const access = await this.access.load(actor, projectId);
    const manager = this.dataSource.manager;
    const files = await this.deliverableFiles(manager, actor, access);
    const layout = layoutFolder(files.map((row) => this.toFolderFile(row)));
    const keys = new Map(files.map((row) => [row.id, row.storage_key]));
    const sources: Source[] = layout.map((entry) => ({
      entry,
      key: keys.get(entry.fileId) ?? '',
    }));
    const recordFiles = await this.recordFiles(manager, access);
    const readme = toWindowsText(this.readme(access, sources.length));
    const manifest = toWindowsText(
      manifestLines(
        sources.map((source) => source.entry),
        [`Project ${projectId}`, `Files: ${sources.length}`],
      ),
    );

    const zip = new ZipFile();
    for (const source of sources) {
      this.addFile(zip, source.entry.path, source.key);
    }
    for (const item of recordFiles) {
      zip.addBuffer(item.content, `${FOLDER_SECTIONS.record}/${item.name}`);
    }
    zip.addBuffer(readme, 'LEIA-ME.txt');
    zip.addBuffer(manifest, 'MANIFESTO.txt');
    zip.end();
    await this.record(
      access,
      actor,
      'project.folder',
      'Project folder exported',
      { files: sources.length },
    );
    await this.send(response, zip, `${projectId}_pasta-completa.zip`);
  }

  private addFile(zip: ZipFile, path: string, key: string): void {
    zip.addReadStreamLazy(path, (callback) => {
      callback(null, this.storage.read(key));
    });
  }

  private async send(
    response: Response,
    zip: ZipFile,
    name: string,
  ): Promise<void> {
    response.status(200);
    response.setHeader('Content-Type', 'application/zip');
    response.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    await pipeline(zip.outputStream, response);
  }

  private record(
    access: ProjectAccess,
    actor: Actor,
    type: string,
    summary: string,
    details: { [key: string]: string | number },
  ): Promise<void> {
    return this.transactions.run(async (manager) => {
      await this.projectLog.record(
        manager,
        access.project.id,
        actor,
        'export',
        summary,
      );
      await this.audit.record(manager, {
        type,
        summary,
        entity: 'project',
        entityId: access.project.id,
        clientId: access.project.clientId,
        details,
      });
    });
  }

  /** The files of the project, plus the contract when the person may see the proposal. */
  private async deliverableFiles(
    manager: EntityManager,
    actor: Actor,
    access: ProjectAccess,
  ): Promise<StoredRow[]> {
    const columns = `f.id, f.name, f.purpose, f.size, f.sha256, ${LINKED_ON} AS linked_on, f.storage_key`;
    const own: StoredRow[] = await manager.query(
      `SELECT ${columns} FROM files f WHERE f.project_id = $1 AND ${DELIVERABLE} ORDER BY f.linked_at, f.name`,
      [access.project.id],
    );
    if (!can(actor, 'proposal.view', { clientId: access.project.clientId })) {
      return own;
    }
    const contract: StoredRow[] = await manager.query(
      `SELECT ${columns} FROM files f
        WHERE f.proposal_id = $1 AND f.purpose = 'contract' AND ${DELIVERABLE}
        ORDER BY f.linked_at, f.name`,
      [access.project.proposalId],
    );
    return [...own, ...contract];
  }

  private toFolderFile(row: StoredRow): FolderFile {
    return {
      id: row.id,
      name: row.name,
      purpose: row.purpose,
      size: Number(row.size),
      sha256: row.sha256,
      linkedOn: row.linked_on,
    };
  }

  private readme(access: ProjectAccess, count: number): string[] {
    const project = access.project;
    return [
      `Projeto ${project.id} - ${project.worksite}`,
      `${project.location}`,
      '',
      'Esta pasta foi gerada pelo portal CDE da Limeira Engenharia.',
      `Arquivos: ${count}`,
      '',
      FOLDER_SECTIONS.models + ': modelos IFC.',
      FOLDER_SECTIONS.sheets + ': pranchas e desenhos.',
      FOLDER_SECTIONS.documents +
        ': contrato, estudo preliminar, complementares e anexos.',
      FOLDER_SECTIONS.record +
        ': registro do projeto e autoria dos documentos.',
      '',
      'MANIFESTO.txt lista o SHA-256 e o tamanho de cada arquivo, para conferir o que foi recebido.',
    ];
  }

  private async recordFiles(
    manager: EntityManager,
    access: ProjectAccess,
  ): Promise<{ name: string; content: Buffer }[]> {
    const id = access.project.id;
    const log: { at: Date; who: string; kind: string; text: string }[] =
      await manager.query(
        `SELECT at, who, kind, text FROM project_log WHERE project_id = $1 ORDER BY id`,
        [id],
      );
    const sets: {
      discipline: string;
      rev: number;
      state: string;
      issued_on: string;
      responsible_name: string;
      responsible_registration: string | null;
    }[] = await manager.query(
      `SELECT discipline, rev, state, issued_on::text, responsible_name, responsible_registration
         FROM sheet_sets WHERE project_id = $1 ORDER BY discipline, rev`,
      [id],
    );
    const documents: {
      code: string;
      rev: number;
      name: string;
      delivered_on: string;
      author_name: string | null;
      author_registration: string | null;
    }[] = await manager.query(
      `SELECT code, rev, name, delivered_on::text, author_name, author_registration
         FROM documents WHERE project_id = $1 AND NOT pending ORDER BY code, rev`,
      [id],
    );
    const registration = (value: string | null): string =>
      value === null ? 'registro nao informado' : value;
    return [
      {
        name: `${id}_registro-do-projeto.txt`,
        content: toWindowsText([
          `Registro do projeto ${id}`,
          '',
          ...log.map(
            (entry) =>
              `${entry.at.toISOString()} | ${entry.who} | ${entry.kind} | ${entry.text}`,
          ),
        ]),
      },
      {
        name: `${id}_autoria-dos-documentos.txt`,
        content: toWindowsText([
          `Autoria dos documentos do projeto ${id}`,
          '',
          'Conjuntos de pranchas',
          ...sets.map(
            (set) =>
              `${set.discipline} rev ${set.rev} (${set.state}) | ${set.issued_on} | ${set.responsible_name} | ${registration(set.responsible_registration)}`,
          ),
          '',
          'Documentos',
          ...documents.map(
            (document) =>
              `${document.code} rev ${document.rev} | ${document.name} | ${document.delivered_on} | ${document.author_name ?? ''} | ${registration(document.author_registration)}`,
          ),
        ]),
      },
    ];
  }
}
