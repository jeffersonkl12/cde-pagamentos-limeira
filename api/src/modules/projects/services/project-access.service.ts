import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { DomainError } from '@common';
import { can } from '@domain';
import type { Action, Actor, ProjectContext } from '@domain';
import { ProjectEntity } from '../entities/project.entity';

export interface ProjectAccess {
  readonly project: ProjectEntity;
  readonly context: ProjectContext;
}

/**
 * Finds a project for a person and works out their relation to it (spec 4.1
 * "papel no projeto"). Anything the person cannot see is "not found" (RN-VIS-01).
 */
@Injectable()
export class ProjectAccessService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Read access, without a lock. */
  load(actor: Actor, id: string): Promise<ProjectAccess> {
    return this.find(this.dataSource.manager, actor, id, false);
  }

  /** The project locked for the rest of the transaction, so commands on it run one at a time. */
  lock(
    manager: EntityManager,
    actor: Actor,
    id: string,
  ): Promise<ProjectAccess> {
    return this.find(manager, actor, id, true);
  }

  /** Refuses with 403 when the person may not perform the action on this project. */
  require(actor: Actor, action: Action, access: ProjectAccess): void {
    const allowed = can(actor, action, {
      clientId: access.project.clientId,
      project: access.context,
    });
    if (!allowed) {
      throw new DomainError('forbidden');
    }
  }

  /** A cancelled or archived project accepts no functional write (spec RN-PRJ-07). */
  requireActive(project: ProjectEntity): void {
    if (project.cancelled !== null || project.archived !== null) {
      throw new DomainError('conflict', { rule: 'RN-PRJ-07' });
    }
  }

  private async find(
    manager: EntityManager,
    actor: Actor,
    id: string,
    lock: boolean,
  ): Promise<ProjectAccess> {
    const builder = manager
      .getRepository(ProjectEntity)
      .createQueryBuilder('project')
      .where('project.id = :id', { id });
    if (lock) {
      builder.setLock('pessimistic_write');
    }
    const project = await builder.getOne();
    if (project === null) {
      throw new DomainError('not_found');
    }
    const context = await this.contextOf(manager, actor, project);
    if (
      (actor.side === 'client' && actor.clientId !== project.clientId) ||
      !can(actor, 'project.view', {
        clientId: project.clientId,
        project: context,
      })
    ) {
      throw new DomainError('not_found');
    }
    return { project, context };
  }

  private async contextOf(
    manager: EntityManager,
    actor: Actor,
    project: ProjectEntity,
  ): Promise<ProjectContext> {
    const assignment: { role: 'coord' | 'ver' }[] = await manager.query(
      `SELECT role FROM project_assignments WHERE project_id = $1 AND user_id = $2`,
      [project.id, actor.id],
    );
    const managers: { n: string }[] = await manager.query(
      `SELECT count(*) AS n FROM users WHERE side = 'limeira' AND role = 'manager' AND active`,
    );
    const pending: { n: string }[] = await manager.query(
      `SELECT count(*) AS n FROM replannings WHERE project_id = $1 AND status = 'pending' AND proposed_by = $2`,
      [project.id, actor.id],
    );
    return {
      limeiraCoordinator:
        actor.side === 'limeira' && project.coordLimeiraId === actor.id,
      clientRole: assignment[0]?.role ?? null,
      noActiveManager: Number(managers[0]?.n ?? '0') === 0,
      ownRequest: Number(pending[0]?.n ?? '0') > 0,
    };
  }
}
