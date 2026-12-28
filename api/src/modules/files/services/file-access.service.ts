import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DomainError } from '@common';
import { Actor, can } from '@domain';
import { ProjectAccessService } from '@projects';

export interface StoredFileRecord {
  id: string;
  name: string;
  mime: string;
  size: string;
  sha256: string;
  purpose: string;
  client_id: string;
  project_id: string | null;
  proposal_id: string | null;
  uploaded_by: string;
  storage_key: string;
  status: string;
  scan_status: string;
  link_type: string | null;
  link_id: string | null;
}

export const RECORD_COLUMNS = `id, name, mime, size, sha256, purpose, client_id, project_id, proposal_id, uploaded_by,
  storage_key, status, scan_status, link_type, link_id`;

/**
 * Decides who may read a file (spec RN-VIS-08): a file follows what it is linked
 * to. Before it is linked only the person who sent it and the Limeira master
 * see it. Anything else answers "not found", the same as a file that does not exist.
 */
@Injectable()
export class FileAccessService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly projects: ProjectAccessService,
  ) {}

  async find(actor: Actor, id: string): Promise<StoredFileRecord> {
    const rows: StoredFileRecord[] = await this.dataSource.query(
      `SELECT ${RECORD_COLUMNS} FROM files WHERE id = $1 AND status <> 'orphan'`,
      [id],
    );
    const file = rows[0];
    if (file === undefined || !(await this.mayRead(actor, file))) {
      throw new DomainError('not_found');
    }
    return file;
  }

  /** A file that has not been scanned yet, or has a virus, is never delivered (spec D-12). */
  requireClean(file: StoredFileRecord): void {
    if (file.scan_status === 'pending' || file.scan_status === 'infected') {
      throw new DomainError('conflict', { rule: 'quarantine' });
    }
  }

  private async mayRead(
    actor: Actor,
    file: StoredFileRecord,
  ): Promise<boolean> {
    if (actor.side === 'client' && actor.clientId !== file.client_id) {
      return false;
    }
    if (file.status === 'pending') {
      return (
        file.uploaded_by === actor.id ||
        (actor.side === 'limeira' && actor.role === 'master')
      );
    }
    if (file.project_id !== null) {
      try {
        await this.projects.load(actor, file.project_id);
        return true;
      } catch {
        return false;
      }
    }
    if (file.proposal_id !== null) {
      return can(actor, 'proposal.view', { clientId: file.client_id });
    }
    if (file.link_type === 'proposal_request') {
      return can(actor, 'proposalRequest.view', { clientId: file.client_id });
    }
    return false;
  }
}
