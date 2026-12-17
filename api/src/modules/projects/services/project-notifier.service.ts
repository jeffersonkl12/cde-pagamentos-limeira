import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { OutboxService } from '@infra';
import type { ProjectEntity } from '../entities/project.entity';

export const PROJECT_EMAIL = 'project.email';

/** Queues the e-mail of a project event to the people who must act on it (the delivery job comes in phase 6). */
@Injectable()
export class ProjectNotifierService {
  constructor(private readonly outbox: OutboxService) {}

  /** To the client's master and the project's client coordinator. */
  async toClient(
    manager: EntityManager,
    project: ProjectEntity,
    event: string,
    extra: { readonly [key: string]: string | number } = {},
  ): Promise<void> {
    const rows: { email: string }[] = await manager.query(
      `SELECT DISTINCT u.email::text AS email FROM users u
        WHERE u.client_id = $1 AND u.active AND (
          u.role = 'master' OR u.id IN (SELECT user_id FROM project_assignments WHERE project_id = $2 AND role = 'coord'))
        ORDER BY email`,
      [project.clientId, project.id],
    );
    await this.enqueue(
      manager,
      project,
      event,
      rows.map((row) => row.email),
      extra,
    );
  }

  /** To the active Limeira managers, who decide replannings. */
  async toManagers(
    manager: EntityManager,
    project: ProjectEntity,
    event: string,
  ): Promise<void> {
    const rows: { email: string }[] = await manager.query(
      `SELECT email::text AS email FROM users WHERE side = 'limeira' AND role = 'manager' AND active ORDER BY email`,
    );
    await this.enqueue(
      manager,
      project,
      event,
      rows.map((row) => row.email),
      {},
    );
  }

  /** To the project's Limeira coordinator. */
  async toLimeira(
    manager: EntityManager,
    project: ProjectEntity,
    event: string,
    extra: { readonly [key: string]: string | number } = {},
  ): Promise<void> {
    const rows: { email: string }[] = await manager.query(
      `SELECT email::text AS email FROM users WHERE id = $1 AND active`,
      [project.coordLimeiraId],
    );
    await this.enqueue(
      manager,
      project,
      event,
      rows.map((row) => row.email),
      extra,
    );
  }

  private enqueue(
    manager: EntityManager,
    project: ProjectEntity,
    event: string,
    to: string[],
    extra: { readonly [key: string]: string | number },
  ): Promise<void> {
    return this.outbox.enqueue(manager, PROJECT_EMAIL, {
      event,
      projectId: project.id,
      to,
      ...extra,
    });
  }
}
