import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import Busboy from 'busboy';
import type { Request } from 'express';
import type { Readable } from 'node:stream';
import { DataSource } from 'typeorm';
import { DomainError } from '@common';
import { AppConfig } from '@config';
import {
  Actor,
  FILE_PURPOSES,
  FilePurpose,
  contentMatches,
  isAllowedExtension,
  isDiscipline,
  mimeOf,
  parseSheetFileName,
  sanitizeFileName,
} from '@domain';
import { RateLimiter } from '@identity';
import { FileResponse } from '../dto/file-response.dto';
import { FileStorage, StoredFile } from './file-storage';
import { UploadPolicy, UploadScope } from './upload-policy.service';

const MAX_FIELDS = 6;
const MAX_FIELD_BYTES = 256;
const MAX_PARTS = 10;
const UPLOADS_PER_HOUR = 120;
const SECONDS_PER_HOUR = 3600;
const FILE_FIELD = 'file';

export interface FileRow {
  id: string;
  name: string;
  mime: string;
  size: string;
  sha256: string;
  purpose: string;
  status: string;
  scan_status: string;
  version: number | null;
  uploaded_at: Date;
}

export const FILE_COLUMNS = `id, name, mime, size, sha256, purpose, status, scan_status, version, uploaded_at`;

export function presentFile(row: FileRow): FileResponse {
  const response = new FileResponse();
  response.id = row.id;
  response.name = row.name;
  response.mime = row.mime;
  response.size = Number(row.size);
  response.sha256 = row.sha256;
  response.purpose = row.purpose;
  response.status = row.status;
  response.scanStatus = row.scan_status;
  response.version = row.version;
  response.uploadedAt = row.uploaded_at.toISOString();
  return response;
}

function invalid(field: string, rule: string): DomainError {
  return new DomainError('validation_failed', {
    details: { fields: [{ field, rules: [rule] }] },
  });
}

function isFilePurpose(value: string): value is FilePurpose {
  return FILE_PURPOSES.some((purpose) => purpose === value);
}

/**
 * `POST /files`: reads the multipart body as a stream, never holding the file
 * in memory (spec RN-DOC-01). The form fields (`purpose`, and `projectId` or
 * `proposalId`) must come before the file, so the person is authorized before a
 * single byte is stored. The file starts `pending`; a command links it (RN-DOC-09).
 */
@Injectable()
export class FilesUploadService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: AppConfig,
    private readonly policy: UploadPolicy,
    private readonly storage: FileStorage,
    private readonly limiter: RateLimiter,
  ) {}

  receive(actor: Actor, request: Request): Promise<FileResponse> {
    return new Promise<FileResponse>((resolve, reject) => {
      const contentType = request.headers['content-type'] ?? '';
      if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
        reject(invalid(FILE_FIELD, 'multipart_required'));
        return;
      }
      const parser = Busboy({
        headers: request.headers,
        defParamCharset: 'utf8',
        limits: {
          files: 1,
          fields: MAX_FIELDS,
          fieldSize: MAX_FIELD_BYTES,
          parts: MAX_PARTS,
          fileSize: this.config.maxUploadBytes,
        },
      });
      const fields = new Map<string, string>();
      let outcome: Promise<FileResponse> | undefined;
      parser.on('field', (name, value) => {
        fields.set(name, value);
      });
      parser.on('file', (name, stream, info) => {
        if (name !== FILE_FIELD || outcome !== undefined) {
          stream.resume();
          return;
        }
        outcome = this.store(actor, fields, stream, info.filename ?? '');
        // The rejection is read below, once the parser has closed.
        outcome.catch(() => stream.resume());
      });
      parser.on('error', () => reject(new DomainError('malformed_request')));
      parser.on('partsLimit', () =>
        reject(invalid(FILE_FIELD, 'too_many_parts')),
      );
      parser.on('filesLimit', () =>
        reject(invalid(FILE_FIELD, 'one_file_only')),
      );
      parser.on('close', () => {
        if (outcome === undefined) {
          reject(invalid(FILE_FIELD, 'required'));
          return;
        }
        outcome.then(resolve, reject);
      });
      request.pipe(parser);
    });
  }

  private async store(
    actor: Actor,
    fields: ReadonlyMap<string, string>,
    stream: Readable & { truncated?: boolean },
    filename: string,
  ): Promise<FileResponse> {
    const purpose = fields.get('purpose') ?? '';
    if (!isFilePurpose(purpose)) {
      throw invalid('purpose', 'unknown_purpose');
    }
    const scope = await this.policy.authorize(
      actor,
      purpose,
      fields.get('projectId'),
      fields.get('proposalId'),
    );
    await this.limiter.hitOrThrow([
      {
        bucket: 'upload',
        key: actor.id,
        limit: UPLOADS_PER_HOUR,
        windowSeconds: SECONDS_PER_HOUR,
      },
    ]);
    const name = sanitizeFileName(filename);
    this.checkName(purpose, name, scope);
    let stored: StoredFile;
    try {
      stored = await this.storage.write(stream, {
        maxBytes: this.config.maxUploadBytes,
        checkHead: (head) => {
          if (!contentMatches(name, head)) {
            throw invalid(FILE_FIELD, 'content_does_not_match_the_type');
          }
        },
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'file_too_large') {
        throw new DomainError('payload_too_large', { rule: 'RN-DOC-01' });
      }
      throw error;
    }
    if (stream.truncated === true || stored.size === 0) {
      await this.storage.remove(stored.key);
      throw stored.size === 0
        ? invalid(FILE_FIELD, 'empty_file')
        : new DomainError('payload_too_large', { rule: 'RN-DOC-01' });
    }
    try {
      return await this.insert(actor, purpose, scope, name, stored);
    } catch (error) {
      await this.storage.remove(stored.key);
      throw error;
    }
  }

  private checkName(
    purpose: FilePurpose,
    name: string,
    scope: UploadScope,
  ): void {
    if (!isAllowedExtension(purpose, name)) {
      throw invalid(FILE_FIELD, 'type_not_allowed');
    }
    if (scope.sheetRules === null || !name.toLowerCase().endsWith('.pdf')) {
      return;
    }
    const parsed = parseSheetFileName(name);
    if (
      parsed === null ||
      parsed.projectId !== scope.sheetRules.projectId ||
      !isDiscipline(parsed.discipline, scope.sheetRules.disciplines)
    ) {
      throw invalid(FILE_FIELD, 'invalid_name');
    }
  }

  private async insert(
    actor: Actor,
    purpose: FilePurpose,
    scope: UploadScope,
    name: string,
    stored: { key: string; size: number; sha256: string },
  ): Promise<FileResponse> {
    const quarantined = this.config.clamavEnabled && actor.side === 'client';
    const rows: FileRow[] = await this.dataSource.query(
      `INSERT INTO files (name, mime, size, sha256, purpose, client_id, project_id, proposal_id, uploaded_by, storage_key, scan_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${FILE_COLUMNS}`,
      [
        name,
        mimeOf(name),
        stored.size,
        stored.sha256,
        purpose,
        scope.clientId,
        scope.projectId,
        scope.proposalId,
        actor.id,
        stored.key,
        quarantined ? 'pending' : 'not_required',
      ],
    );
    const row = rows[0];
    if (row === undefined) {
      throw new DomainError('internal_error');
    }
    return presentFile(row);
  }
}
