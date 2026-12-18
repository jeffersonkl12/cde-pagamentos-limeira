import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Response } from 'express';
import { pipeline } from 'node:stream/promises';
import { DataSource } from 'typeorm';
import { DomainError } from '@common';
import { Actor } from '@domain';
import { FileAccessService, FileStorage } from '@files';
import { ConversionResponse } from '../dto/conversion-response.dto';

interface ConversionRow {
  status: string;
  attempts: number;
  frag_key: string | null;
  frag_size: string | null;
  frag_sha256: string | null;
  last_error: string | null;
  finished_at: Date | null;
}

const COLUMNS = `status, attempts, frag_key, frag_size, frag_sha256, last_error, finished_at`;

/**
 * Reads of the converted models. Whoever may read the IFC may read its
 * `.frag`: the access follows the original file (spec RN-VIS-08).
 */
@Injectable()
export class FragmentsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: FileAccessService,
    private readonly storage: FileStorage,
  ) {}

  async status(actor: Actor, fileId: string): Promise<ConversionResponse> {
    const row = await this.row(actor, fileId);
    const response = new ConversionResponse();
    response.status = row.status;
    response.attempts = row.attempts;
    response.size = row.frag_size === null ? null : Number(row.frag_size);
    response.error = row.last_error;
    response.finishedAt = row.finished_at?.toISOString() ?? null;
    return response;
  }

  async send(
    actor: Actor,
    fileId: string,
    ifNoneMatch: string | undefined,
    response: Response,
  ): Promise<void> {
    const row = await this.row(actor, fileId);
    if (
      row.status !== 'done' ||
      row.frag_key === null ||
      row.frag_sha256 === null
    ) {
      throw new DomainError('not_found');
    }
    const etag = `"${row.frag_sha256}"`;
    response.setHeader('ETag', etag);
    response.setHeader('Cache-Control', 'private, no-cache');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (ifNoneMatch === etag) {
      response.status(304).end();
      return;
    }
    response.status(200);
    response.setHeader('Content-Type', 'application/octet-stream');
    response.setHeader('Content-Length', String(row.frag_size ?? 0));
    await pipeline(this.storage.read(row.frag_key), response);
  }

  private async row(actor: Actor, fileId: string): Promise<ConversionRow> {
    const file = await this.access.find(actor, fileId);
    this.access.requireClean(file);
    const rows: ConversionRow[] = await this.dataSource.query(
      `SELECT ${COLUMNS} FROM model_conversions WHERE file_id = $1`,
      [file.id],
    );
    const row = rows[0];
    if (row === undefined) {
      throw new DomainError('not_found');
    }
    return row;
  }
}
