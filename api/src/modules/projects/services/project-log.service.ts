import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { Actor } from '@domain';

/** Kinds of project log entry (spec RN-PRJ-05), in English. */
export type LogKind =
  | 'permission'
  | 'profile'
  | 'access'
  | 'view'
  | 'download'
  | 'note'
  | 'decision'
  | 'publication'
  | 'update'
  | 'upload'
  | 'export'
  | 'request'
  | 'payment'
  | 'file'
  | 'schedule';

/**
 * The project log is written by the server as a side effect of a command, in
 * the name of whoever ran it and on their side (spec RN-PRJ-05). Clients never write it.
 */
@Injectable()
export class ProjectLogService {
  async record(
    manager: EntityManager,
    projectId: string,
    actor: Actor | null,
    kind: LogKind,
    text: string,
  ): Promise<void> {
    if (actor === null) {
      await manager.query(
        `INSERT INTO project_log (project_id, side, who, kind, text) VALUES ($1, 'system', 'system', $2, $3)`,
        [projectId, kind, text],
      );
      return;
    }
    await manager.query(
      `INSERT INTO project_log (project_id, side, user_id, who, kind, text)
       SELECT $1, u.side, u.id, u.name, $3, $4 FROM users u WHERE u.id = $2`,
      [projectId, actor.id, kind, text],
    );
  }
}
