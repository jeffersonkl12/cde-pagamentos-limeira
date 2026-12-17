import { Injectable } from '@nestjs/common';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import { Actor } from '@domain';
import {
  DeliveryService,
  ProjectAccessService,
  ProjectLogService,
} from '@projects';
import { ConfirmDownloadDto } from '../dto/document-requests.dto';
import { DownloadConfirmationResponse } from '../dto/document-response.dto';

/**
 * A download only counts once the file reached the browser whole: the front
 * end sends the size and SHA-256 it computed and the server compares them
 * with what it stored. Opening in the viewer never counts (spec RN-DOC-03).
 * A project that is archived or has all its final files downloaded by the
 * client is archived here (RN-ARQ-02).
 */
@Injectable()
export class DownloadsService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly delivery: DeliveryService,
    private readonly projectLog: ProjectLogService,
    private readonly audit: AuditService,
  ) {}

  confirm(
    actor: Actor,
    projectId: string,
    input: ConfirmDownloadDto,
  ): Promise<DownloadConfirmationResponse> {
    return this.transactions.run(async (manager) => {
      // Reading is all it takes: an archived project still lets people download (RN-ARQ-03).
      const access = await this.access.lock(manager, actor, projectId);
      const rows: { id: string; name: string; size: string; sha256: string }[] =
        await manager.query(
          `SELECT id, name, size, sha256 FROM files
            WHERE id = $1 AND project_id = $2 AND status = 'linked'`,
          [input.fileId, projectId],
        );
      const file = rows[0];
      if (file === undefined) {
        throw new DomainError('not_found');
      }
      if (Number(file.size) !== input.size || file.sha256 !== input.sha256) {
        throw new DomainError('conflict', { rule: 'RN-DOC-03' });
      }
      const inserted: { key: string }[] = await manager.query(
        `INSERT INTO project_queries (project_id, kind, key, user_id)
         VALUES ($1, 'downloaded', $2, $3) ON CONFLICT DO NOTHING RETURNING key`,
        [projectId, file.id, actor.id],
      );
      if (inserted.length > 0) {
        await this.projectLog.record(
          manager,
          projectId,
          actor,
          'download',
          `Download confirmed: ${file.name}`,
        );
        await this.audit.record(manager, {
          type: 'file.download_confirmed',
          summary: 'Download confirmed',
          entity: 'file',
          entityId: file.id,
          clientId: access.project.clientId,
        });
      }
      const archived =
        actor.side === 'client' &&
        (await this.delivery.archiveByDownloads(
          manager,
          access.project,
          actor.id,
        ));
      const response = new DownloadConfirmationResponse();
      response.confirmed = true;
      response.archived = archived;
      return response;
    });
  }
}
