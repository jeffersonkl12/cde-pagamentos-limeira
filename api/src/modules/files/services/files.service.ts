import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { DomainError } from '@common';
import { Actor, FilePurpose } from '@domain';

/** What a command expects of the file it links (spec RN-DOC-09). */
export interface AttachTarget {
  readonly purpose: FilePurpose;
  /** The one the file was uploaded to; neither for a file of a proposal request. */
  readonly projectId?: string;
  readonly proposalId?: string;
  readonly linkType: string;
  readonly linkId: string;
  readonly label?: string;
}

export interface LinkedFile {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly sha256: string;
  readonly version: number;
}

interface PendingRow {
  id: string;
  name: string;
  size: string;
  sha256: string;
  purpose: string;
  client_id: string;
  project_id: string | null;
  proposal_id: string | null;
  uploaded_by: string;
  status: string;
  scan_status: string;
}

function refuse(rule: string): DomainError {
  return new DomainError('validation_failed', {
    details: { fields: [{ field: 'fileId', rules: [rule] }] },
  });
}

/**
 * The only way a file leaves `pending`. A domain command calls it inside its
 * own transaction, so the file is linked if and only if the command committed;
 * when it fails nothing is linked and the file is collected as an orphan
 * (spec RN-DOC-09, T-CONC-08).
 */
@Injectable()
export class FilesService {
  async attach(
    manager: EntityManager,
    actor: Actor,
    fileId: string,
    target: AttachTarget,
  ): Promise<LinkedFile> {
    const rows: PendingRow[] = await manager.query(
      `SELECT id, name, size, sha256, purpose, client_id, project_id, proposal_id, uploaded_by, status, scan_status
         FROM files WHERE id = $1 FOR UPDATE`,
      [fileId],
    );
    const file = rows[0];
    // Someone else's upload looks exactly like one that does not exist.
    if (file === undefined || file.uploaded_by !== actor.id) {
      throw refuse('unknown_file');
    }
    if (file.status !== 'pending') {
      throw refuse('already_linked');
    }
    if (file.purpose !== target.purpose) {
      throw refuse('wrong_purpose');
    }
    if (
      file.project_id !== (target.projectId ?? null) ||
      file.proposal_id !== (target.proposalId ?? null)
    ) {
      throw refuse('wrong_scope');
    }
    if (file.scan_status === 'infected') {
      throw refuse('infected');
    }
    const version = await this.nextVersion(manager, file, target.linkId);
    await manager.query(
      `UPDATE files SET status = 'linked', link_type = $2, link_id = $3, label = $4, version = $5, linked_at = now()
        WHERE id = $1`,
      [fileId, target.linkType, target.linkId, target.label ?? null, version],
    );
    return {
      id: file.id,
      name: file.name,
      size: Number(file.size),
      sha256: file.sha256,
      version,
    };
  }

  async attachAll(
    manager: EntityManager,
    actor: Actor,
    fileIds: readonly string[],
    target: AttachTarget,
  ): Promise<LinkedFile[]> {
    if (new Set(fileIds).size !== fileIds.length) {
      throw refuse('duplicate_file');
    }
    const linked: LinkedFile[] = [];
    for (const fileId of fileIds) {
      linked.push(await this.attach(manager, actor, fileId, target));
    }
    return linked;
  }

  /** Same name in the same project, proposal or request: the next version, never an overwrite (spec RN-DOC-10). */
  private async nextVersion(
    manager: EntityManager,
    file: PendingRow,
    linkId: string,
  ): Promise<number> {
    const [column, value] =
      file.project_id !== null
        ? ['project_id', file.project_id]
        : file.proposal_id !== null
          ? ['proposal_id', file.proposal_id]
          : ['link_id', linkId];
    const rows: { next: number }[] = await manager.query(
      `SELECT coalesce(max(version), 0) + 1 AS next FROM files
        WHERE status = 'linked' AND name = $1 AND ${column} = $2`,
      [file.name, value],
    );
    return rows[0]?.next ?? 1;
  }
}
