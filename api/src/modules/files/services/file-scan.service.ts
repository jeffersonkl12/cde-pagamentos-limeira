import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuditService } from '@audit';
import { TransactionService } from '@database';
import { AppConfig } from '@config';
import { scanWithClamd } from './clamd';
import { FileStorage } from './file-storage';

export interface ScanReport {
  readonly clean: number;
  readonly infected: number;
  /** Files clamd could not answer for: they stay in quarantine and are tried again. */
  readonly failed: number;
}

const DEFAULT_BATCH = 50;

/**
 * Scans the files in quarantine with ClamAV (spec D-12, SEG-11). A client's
 * upload waits as `pending` until a verdict arrives; nobody can download it
 * meanwhile. An infected file stays infected and is never delivered. The
 * scheduler of phase 6 will run this; until then the CLI does.
 */
@Injectable()
export class FileScanService {
  private readonly logger = new Logger(FileScanService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
    private readonly storage: FileStorage,
    private readonly config: AppConfig,
  ) {}

  async scanPending(limit: number = DEFAULT_BATCH): Promise<ScanReport> {
    if (!this.config.clamavEnabled) {
      return { clean: 0, infected: 0, failed: 0 };
    }
    const queue: {
      id: string;
      storage_key: string;
      client_id: string;
      name: string;
    }[] = await this.dataSource.query(
      `SELECT id, storage_key, client_id, name FROM files
          WHERE scan_status = 'pending' AND status <> 'orphan' ORDER BY uploaded_at LIMIT $1`,
      [limit],
    );
    let clean = 0;
    let infected = 0;
    let failed = 0;
    for (const file of queue) {
      try {
        const verdict = await scanWithClamd(
          this.storage.read(file.storage_key),
          {
            host: this.config.clamdHost,
            port: this.config.clamdPort,
          },
        );
        await this.transactions.run(async (manager) => {
          await manager.query(
            `UPDATE files SET scan_status = $2 WHERE id = $1`,
            [file.id, verdict.kind === 'clean' ? 'clean' : 'infected'],
          );
          if (verdict.kind === 'infected') {
            await this.audit.record(manager, {
              type: 'file.infected',
              summary: 'A file was found infected and stays in quarantine',
              entity: 'file',
              entityId: file.id,
              clientId: file.client_id,
              details: { signature: verdict.signature },
            });
          }
        });
        if (verdict.kind === 'clean') {
          clean += 1;
        } else {
          infected += 1;
          this.logger.error(
            `File ${file.id} is infected (${verdict.signature})`,
          );
        }
      } catch (error) {
        failed += 1;
        this.logger.warn(
          `Could not scan ${file.id}: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }
    return { clean, infected, failed };
  }
}
