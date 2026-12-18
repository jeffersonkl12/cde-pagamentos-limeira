import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import {
  Actor,
  cameraFromBcf,
  fromBcfType,
  isNoteView,
  sectionFromBcf,
} from '@domain';
import type { NoteView } from '@domain';
import { FileStorage, FilesService } from '@files';
import { ProjectAccessService } from '@projects';
import { CreateNoteDto } from '../dto/note-requests.dto';
import { ImportBcfDto, ImportBcfResponse } from '../dto/bcf.dto';
import { parseMarkup, parseVersion, parseViewpoint } from './bcf-xml';
import type { BcfTopic } from './bcf-xml';
import { BCF_LIMITS, BcfZipFailure, readBcfZip } from './bcf-zip';
import { NotesService } from './notes.service';

const MAX_TOPICS = 200;
const BODY_MAX = 4000;
const TITLE_MAX = 200;
const SUPPORTED_VERSIONS = ['2.0', '2.1', '3.0'];
const MARKUP = /(^|\/)markup\.bcf$/i;

function invalid(rule: string): DomainError {
  return new DomainError('validation_failed', {
    details: { fields: [{ field: 'fileId', rules: [rule] }] },
  });
}

/** The portal's text fields refuse quotes, angle brackets and backticks (spec SEG-08). */
function safe(text: string): string {
  return text.replace(/["<>`]/g, "'");
}

function dirOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash + 1);
}

/**
 * Imports the topics of a BCF 2.1 or 3.0 file as notes (spec RF-NOT-03,
 * RN-NOT-11). The whole file is one transaction: either every topic becomes a
 * note or none does. The notes belong to the person who imports, and keep
 * where they came from in `origin`.
 */
@Injectable()
export class BcfImportService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly files: FilesService,
    private readonly storage: FileStorage,
    private readonly notes: NotesService,
    private readonly audit: AuditService,
  ) {}

  import(
    actor: Actor,
    projectId: string,
    input: ImportBcfDto,
  ): Promise<ImportBcfResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, projectId);
      this.access.require(actor, 'note.write', access);
      this.access.requireActive(access.project);
      await this.files.attach(manager, actor, input.fileId, {
        purpose: 'bcf',
        projectId,
        linkType: 'bcf_import',
        linkId: randomUUID(),
      });
      const stored = await this.stored(manager, input.fileId);
      const topics = await this.topics(await this.load(stored.key));

      const response = new ImportBcfResponse();
      response.imported = 0;
      response.skipped = 0;
      response.codes = [];
      for (const { topic, view } of topics) {
        const note = this.toNote(topic, view, input);
        if (note === null) {
          response.skipped += 1;
          continue;
        }
        const id = await this.notes.insert(manager, actor, access, note, {
          author: safe(topic.author),
          date: topic.date,
          file: stored.name,
        });
        const code: { code: string }[] = await manager.query(
          `SELECT code FROM notes WHERE id = $1`,
          [id],
        );
        response.codes.push(code[0]?.code ?? id);
        response.imported += 1;
      }
      await this.audit.record(manager, {
        type: 'note.bcf_imported',
        summary: `BCF imported (${response.imported} notes)`,
        entity: 'project',
        entityId: projectId,
        clientId: access.project.clientId,
        details: {
          projectId,
          imported: response.imported,
          skipped: response.skipped,
        },
      });
      return response;
    });
  }

  private async stored(
    manager: EntityManager,
    fileId: string,
  ): Promise<{ key: string; name: string }> {
    const rows: { storage_key: string; name: string }[] = await manager.query(
      `SELECT storage_key, name FROM files WHERE id = $1`,
      [fileId],
    );
    const row = rows[0];
    if (row === undefined) {
      throw invalid('unknown_file');
    }
    return { key: row.storage_key, name: row.name };
  }

  private async load(key: string): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of this.storage.read(key)) {
      if (!Buffer.isBuffer(chunk)) {
        throw invalid('not_a_bcf_file');
      }
      size += chunk.length;
      if (size > BCF_LIMITS.fileBytes) {
        throw invalid('bcf_file_too_large');
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  private async topics(
    content: Buffer,
  ): Promise<{ topic: BcfTopic; view: NoteView | null }[]> {
    let files: Map<string, string>;
    try {
      files = await readBcfZip(content);
    } catch (error) {
      throw invalid(
        error instanceof BcfZipFailure ? error.reason : 'not_a_bcf_file',
      );
    }
    const version = parseVersion(files.get('bcf.version') ?? '');
    if (version === null || !SUPPORTED_VERSIONS.includes(version)) {
      throw invalid('unsupported_bcf_version');
    }
    const markups = [...files.keys()].filter((path) => MARKUP.test(path));
    if (markups.length > MAX_TOPICS) {
      throw invalid('too_many_topics');
    }
    const result: { topic: BcfTopic; view: NoteView | null }[] = [];
    for (const path of markups.sort()) {
      const topic = parseMarkup(files.get(path) ?? '');
      if (topic === null) {
        throw invalid('malformed_topic');
      }
      result.push({ topic, view: this.view(topic, dirOf(path), files) });
    }
    return result;
  }

  private view(
    topic: BcfTopic,
    folder: string,
    files: ReadonlyMap<string, string>,
  ): NoteView | null {
    for (const name of topic.viewpointFiles) {
      const xml = files.get(`${folder}${name}`);
      const parsed = xml === undefined ? null : parseViewpoint(xml);
      if (parsed === null) {
        continue;
      }
      const camera =
        parsed.camera === null ? null : cameraFromBcf(parsed.camera);
      const firstPlane = parsed.planes[0];
      const section =
        firstPlane === undefined ? null : sectionFromBcf(firstPlane);
      const view: NoteView = {
        ...(camera === null ? {} : { camera }),
        ...(parsed.guids.length === 0
          ? {}
          : { guids: parsed.guids.slice(0, 2000) }),
        ...(section === null ? {} : { section }),
      };
      // What cannot be stored as a well formed view is dropped; the topic itself still comes in.
      if (Object.keys(view).length > 0 && isNoteView(view)) {
        return view;
      }
    }
    return null;
  }

  private toNote(
    topic: BcfTopic,
    view: NoteView | null,
    input: ImportBcfDto,
  ): CreateNoteDto | null {
    const comments = topic.comments.map((comment) => {
      const who = comment.author === '' ? '' : `${comment.author}: `;
      return `${who}${comment.text}`;
    });
    const body = safe(
      [topic.description, ...comments]
        .filter((part) => part !== '')
        .join('\n\n'),
    ).slice(0, BODY_MAX);
    const title = safe(
      topic.title !== '' ? topic.title : (body.split('\n')[0] ?? ''),
    )
      .trim()
      .slice(0, TITLE_MAX);
    if (title === '' && body === '') {
      return null;
    }
    return this.fill(title, body, topic, view, input);
  }

  private fill(
    title: string,
    body: string,
    topic: BcfTopic,
    view: NoteView | null,
    input: ImportBcfDto,
  ): CreateNoteDto {
    const note = new CreateNoteDto();
    note.kind = fromBcfType(topic.type);
    note.title = title === '' ? body.slice(0, TITLE_MAX) : title;
    note.body = body === '' ? title : body;
    note.phase = input.phase;
    if (input.sheetCode !== undefined) {
      note.sheetCode = input.sheetCode;
    }
    if (view !== null) {
      note.view = view;
    }
    return note;
  }
}
