import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import { Actor, canOpenInline, isActiveContent, parseByteRange } from '@domain';
import { ProjectLogService } from '@projects';
import { FileAccessService, StoredFileRecord } from './file-access.service';
import { FileStorage } from './file-storage';

const ACTIVE_CONTENT_POLICY =
  "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
const FIRST_PRINTABLE = 0x20;
const LAST_PRINTABLE = 0x7e;

/** `attachment; filename="plan.pdf"; filename*=UTF-8''plan.pdf`, safe for any name (spec 8.3). */
function contentDisposition(
  kind: 'attachment' | 'inline',
  name: string,
): string {
  const fallback = Array.from(name, (character) => {
    const code = character.charCodeAt(0);
    const printable = code >= FIRST_PRINTABLE && code <= LAST_PRINTABLE;
    return printable && character !== '\\' && character !== '%'
      ? character
      : '_';
  }).join('');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * `GET /files/{id}`: streams the content with `Range` support. Opening in the
 * viewer (`?ver=1`) is not a download and is not counted; a normal download
 * writes an audit event and, for a project file, the project log (spec RN-DOC-03).
 * Active content never runs on the portal's origin (spec RN-DOC-04).
 */
@Injectable()
export class FileDownloadService {
  constructor(
    private readonly access: FileAccessService,
    private readonly storage: FileStorage,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
    private readonly projectLog: ProjectLogService,
  ) {}

  async serve(
    actor: Actor,
    id: string,
    view: boolean,
    rangeHeader: string | undefined,
    response: Response,
  ): Promise<void> {
    const file = await this.access.find(actor, id);
    this.access.requireClean(file);
    const size = Number(file.size);
    const range = parseByteRange(rangeHeader, size);
    if (range.kind === 'unsatisfiable') {
      response.setHeader('Content-Range', `bytes */${size}`);
      throw new DomainError('range_not_satisfiable');
    }
    const partial = range.kind === 'partial';
    const start = partial ? range.start : 0;
    const end = partial ? range.end : Math.max(size - 1, 0);
    if (!view && start === 0) {
      await this.recordDownload(actor, file);
    }
    this.setHeaders(
      response,
      file,
      view,
      size,
      partial ? { start, end } : null,
    );
    if (size === 0) {
      response.end();
      return;
    }
    const content: Readable = this.storage.read(
      file.storage_key,
      partial ? { start, end } : undefined,
    );
    await pipeline(content, response);
  }

  private setHeaders(
    response: Response,
    file: StoredFileRecord,
    view: boolean,
    size: number,
    range: { start: number; end: number } | null,
  ): void {
    const inline = view && canOpenInline(file.name);
    response.status(range === null ? 200 : 206);
    response.setHeader('Content-Type', file.mime);
    response.setHeader('Accept-Ranges', 'bytes');
    response.setHeader('ETag', `"${file.sha256}"`);
    response.setHeader('Cache-Control', 'private, no-cache');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Disposition',
      contentDisposition(inline ? 'inline' : 'attachment', file.name),
    );
    if (isActiveContent(file.name)) {
      response.setHeader('Content-Security-Policy', ACTIVE_CONTENT_POLICY);
    }
    if (range === null) {
      response.setHeader('Content-Length', String(size));
    } else {
      response.setHeader('Content-Length', String(range.end - range.start + 1));
      response.setHeader(
        'Content-Range',
        `bytes ${range.start}-${range.end}/${size}`,
      );
    }
  }

  private recordDownload(actor: Actor, file: StoredFileRecord): Promise<void> {
    return this.transactions.run(async (manager) => {
      await this.audit.record(manager, {
        type: 'file.downloaded',
        summary: 'File downloaded',
        entity: 'file',
        entityId: file.id,
        clientId: file.client_id,
        details: { name: file.name },
      });
      if (file.project_id !== null) {
        await this.projectLog.record(
          manager,
          file.project_id,
          actor,
          'download',
          `Downloaded ${file.name}`,
        );
      }
    });
  }
}
