import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError, Page, PageQuery, decodeCursor, toPage } from '@common';
import { TransactionService } from '@database';
import {
  Actor,
  Clock,
  DEFAULT_PROJECT_WEEKS,
  PLAN_DISCIPLINES,
  addBusinessDays,
  briefingCode,
  buildSchedule,
  isBusinessDate,
} from '@domain';
import type { BusinessDate, Plan } from '@domain';
import { LogEntryResponse, ProjectResponse } from '../dto/project-response.dto';
import { ProjectEntity } from '../entities/project.entity';
import { ProjectAccessService } from './project-access.service';
import { ProjectLogService } from './project-log.service';
import { ProjectViewService } from './project-view.service';

/** Everything the contracting hands over to open a project (spec RN-CTR-10). */
export interface NewProject {
  readonly code: string | undefined;
  readonly clientId: string;
  readonly proposalId: string;
  readonly worksite: string;
  readonly location: string;
  readonly plan: Plan;
  readonly areaHundredths: number;
  readonly valueCents: number;
  readonly startOn: BusinessDate | undefined;
  readonly weeks: number | undefined;
  readonly coordLimeiraId: string;
  readonly coordClientId: string;
}

const CODE_PATTERN = /^[0-9]{3,6}$/;
const MIN_WEEKS = 4;
const MAX_WEEKS = 104;
/** Serializes the choice of project codes. */
const PROJECT_CODE_LOCK = 7_301_001;

interface Author {
  readonly userId: string | null;
  readonly designerId: string | null;
  readonly name: string;
  readonly registration: string | null;
}

function invalid(field: string, rule: string): DomainError {
  return new DomainError('validation_failed', {
    details: { fields: [{ field, rules: [rule] }] },
  });
}

@Injectable()
export class ProjectsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly access: ProjectAccessService,
    private readonly view: ProjectViewService,
    private readonly projectLog: ProjectLogService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /**
   * Creates the project with its schedule, responsibilities, coordination and
   * phases, inside the caller's transaction (spec RN-CTR-10). The briefing
   * document waits for the files phase.
   */
  async create(
    manager: EntityManager,
    actor: Actor,
    input: NewProject,
  ): Promise<ProjectEntity> {
    await manager.query('SELECT pg_advisory_xact_lock($1)', [
      PROJECT_CODE_LOCK,
    ]);
    const today = this.clock.today();
    const code = input.code ?? (await this.nextCode(manager));
    if (!CODE_PATTERN.test(code)) {
      throw invalid('code', 'invalid_code');
    }
    const taken: { n: string }[] = await manager.query(
      `SELECT count(*) AS n FROM projects WHERE id = $1`,
      [code],
    );
    if (Number(taken[0]?.n ?? '0') > 0) {
      throw new DomainError('conflict', {
        rule: 'RN-CTR-10',
        details: { fields: [{ field: 'code', rules: ['taken'] }] },
      });
    }
    const startOn = input.startOn ?? addBusinessDays(today, 1);
    if (!isBusinessDate(startOn)) {
      throw invalid('startOn', 'invalid_date');
    }
    const weeks = input.weeks ?? DEFAULT_PROJECT_WEEKS;
    if (!Number.isInteger(weeks) || weeks < MIN_WEEKS || weeks > MAX_WEEKS) {
      throw invalid('weeks', 'out_of_range');
    }
    await this.requirePerson(
      manager,
      input.coordLimeiraId,
      'limeira',
      null,
      'coordLimeiraId',
    );
    await this.requirePerson(
      manager,
      input.coordClientId,
      'client',
      input.clientId,
      'coordClientId',
    );

    const project = manager.getRepository(ProjectEntity).create({
      id: code,
      clientId: input.clientId,
      proposalId: input.proposalId,
      worksite: input.worksite,
      location: input.location,
      plan: input.plan,
      areaHundredths: input.areaHundredths,
      valueCents: input.valueCents,
      startOn,
      weeks,
      coordLimeiraId: input.coordLimeiraId,
      cancelled: null,
      archived: null,
      fullDeliveryAt: null,
    });
    await manager.save(project);
    await manager.query(
      `INSERT INTO project_assignments (project_id, user_id, role) VALUES ($1, $2, 'coord')`,
      [code, input.coordClientId],
    );
    const starter: {
      name: string;
      professional_registration: string | null;
    }[] = await manager.query(
      `SELECT name, professional_registration FROM users WHERE id = $1`,
      [actor.id],
    );
    for (const discipline of PLAN_DISCIPLINES[input.plan]) {
      await manager.query(
        `INSERT INTO project_responsibles (project_id, discipline, user_id, name, registration)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          code,
          discipline,
          actor.id,
          starter[0]?.name ?? '',
          starter[0]?.professional_registration ?? null,
        ],
      );
    }
    const schedule = buildSchedule(startOn, weeks);
    for (const [index, stage] of schedule.entries()) {
      await manager.query(
        `INSERT INTO project_stages (project_id, ord, phase, start_on, end_on, real_start_on)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          code,
          index + 1,
          stage.phase,
          stage.startOn,
          stage.endOn,
          index === 0 && startOn <= today ? startOn : null,
        ],
      );
    }
    for (const phase of ['preliminary', 'conceptual', 'basic', 'executive']) {
      await manager.query(
        `INSERT INTO project_phases (project_id, phase) VALUES ($1, $2)`,
        [code, phase],
      );
    }
    // Limeira's first document of every project, delivered later (spec RN-APR-08).
    await manager.query(
      `INSERT INTO documents (project_id, doc_group, code, name, rev, side, pending, review, created_by)
       VALUES ($1, 'preliminary', $2, 'Briefing', 1, 'limeira', true, 'none', $3)`,
      [code, briefingCode(code), actor.id],
    );
    await this.projectLog.record(
      manager,
      code,
      actor,
      'update',
      'Project started',
    );
    await this.audit.record(manager, {
      type: 'project.created',
      summary: 'Project started',
      entity: 'project',
      entityId: code,
      clientId: input.clientId,
      details: { proposalId: input.proposalId, startOn, weeks },
    });
    return project;
  }

  /** The project as the actor may see it, read inside the caller's transaction. */
  present(
    manager: EntityManager,
    actor: Actor,
    project: ProjectEntity,
  ): Promise<ProjectResponse> {
    return this.view.build(manager, actor, project);
  }

  async get(actor: Actor, id: string): Promise<ProjectResponse> {
    const { project } = await this.access.load(actor, id);
    return this.view.build(this.dataSource.manager, actor, project);
  }

  async list(actor: Actor, query: PageQuery): Promise<Page<ProjectResponse>> {
    const after = decodeCursor(query.cursor);
    const builder = this.dataSource
      .getRepository(ProjectEntity)
      .createQueryBuilder('project')
      .orderBy('project.createdAt', 'DESC')
      .addOrderBy('project.id', 'DESC')
      .limit(query.limit + 1);
    if (actor.side === 'client') {
      builder.where('project.clientId = :clientId', {
        clientId: actor.clientId,
      });
      if (actor.role === 'staff') {
        builder.andWhere(
          `EXISTS (SELECT 1 FROM project_assignments a WHERE a.project_id = project.id AND a.user_id = :userId)`,
          { userId: actor.id },
        );
      }
    }
    if (after !== undefined) {
      builder.andWhere(
        '(project.createdAt, project.id) < (:sortKey, :id)',
        after,
      );
    }
    const page = toPage(await builder.getMany(), query.limit, (row) => ({
      sortKey: row.createdAt.toISOString(),
      id: row.id,
    }));
    const items: ProjectResponse[] = [];
    for (const row of page.items) {
      items.push(await this.view.build(this.dataSource.manager, actor, row));
    }
    return { ...page, items };
  }

  /** The Limeira master names another master or staff person as coordinator (spec RN-CAD-05). */
  changeLimeiraCoordinator(
    actor: Actor,
    id: string,
    userId: string,
  ): Promise<ProjectResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, id);
      this.access.require(actor, 'coordination.limeira.change', access);
      this.access.requireActive(access.project);
      await this.requirePerson(manager, userId, 'limeira', null, 'userId');
      access.project.coordLimeiraId = userId;
      await manager.save(access.project);
      await this.projectLog.record(
        manager,
        id,
        actor,
        'permission',
        'Limeira coordinator changed',
      );
      await this.audit.record(manager, {
        type: 'project.coordination_changed',
        summary: 'Limeira coordinator changed',
        entity: 'project',
        entityId: id,
        clientId: access.project.clientId,
      });
      return this.view.build(manager, actor, access.project);
    });
  }

  /** The Limeira master names the author who signs a discipline of the project (spec RF-PRJ-04). */
  changeResponsible(
    actor: Actor,
    id: string,
    discipline: string,
    authorId: string,
  ): Promise<ProjectResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, id);
      this.access.require(actor, 'coordination.limeira.change', access);
      this.access.requireActive(access.project);
      const author = await this.requireAuthor(manager, authorId);
      // The CTE makes the driver return plain rows: a bare UPDATE ... RETURNING comes back as [rows, count].
      const changed: { discipline: string }[] = await manager.query(
        `WITH changed AS (
           UPDATE project_responsibles
              SET user_id = $3, designer_id = $4, name = $5, registration = $6
            WHERE project_id = $1 AND discipline = $2 RETURNING discipline)
         SELECT discipline FROM changed`,
        [
          id,
          discipline,
          author.userId,
          author.designerId,
          author.name,
          author.registration,
        ],
      );
      // The plan of the project does not include this discipline.
      if (changed.length === 0) {
        throw new DomainError('not_found');
      }
      await this.projectLog.record(
        manager,
        id,
        actor,
        'permission',
        `Author of ${discipline} changed to ${author.name}`,
      );
      await this.audit.record(manager, {
        type: 'project.responsible_changed',
        summary: 'Discipline author changed',
        entity: 'project',
        entityId: id,
        clientId: access.project.clientId,
        details: { discipline, authorId },
      });
      return this.view.build(manager, actor, access.project);
    });
  }

  /** Who may sign documents: an active master or staff person, or an active designer (spec RN-CAD-05). */
  private async requireAuthor(
    manager: EntityManager,
    authorId: string,
  ): Promise<Author> {
    const rows: Author[] = await manager.query(
      `SELECT id AS "userId", NULL AS "designerId", name, professional_registration AS registration
         FROM users WHERE id = $1 AND side = 'limeira' AND active AND role IN ('master', 'staff')
       UNION ALL
       SELECT NULL, id, name, registration FROM designers WHERE id = $1 AND active`,
      [authorId],
    );
    const author = rows[0];
    if (author === undefined) {
      throw invalid('authorId', 'cannot_sign');
    }
    return author;
  }

  /**
   * The client master assigns a person of the company to the project: as the
   * single coordinator (the previous one becomes a viewer) or as a viewer (spec RN-CAD-06).
   */
  assign(
    actor: Actor,
    id: string,
    userId: string,
    role: 'coord' | 'ver',
  ): Promise<ProjectResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, id);
      this.access.require(actor, 'coordination.client.change', access);
      this.access.requireActive(access.project);
      await this.requirePerson(
        manager,
        userId,
        'client',
        access.project.clientId,
        'userId',
        role === 'coord',
      );
      if (role === 'coord') {
        await manager.query(
          `UPDATE project_assignments SET role = 'ver' WHERE project_id = $1 AND role = 'coord' AND user_id <> $2`,
          [id, userId],
        );
      } else {
        await this.refuseDemotingTheCoordinator(manager, id, userId);
      }
      await manager.query(
        `INSERT INTO project_assignments (project_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
        [id, userId, role],
      );
      await this.projectLog.record(
        manager,
        id,
        actor,
        'permission',
        `Client ${role === 'coord' ? 'coordinator' : 'viewer'} assigned`,
      );
      await this.audit.record(manager, {
        type: 'project.assignment_changed',
        summary: 'Client assignment changed',
        entity: 'project',
        entityId: id,
        clientId: access.project.clientId,
        details: { userId, role },
      });
      return this.view.build(manager, actor, access.project);
    });
  }

  /** Removes a viewer; the coordinator can only be replaced, never left out (spec RN-CAD-06). */
  unassign(actor: Actor, id: string, userId: string): Promise<ProjectResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, id);
      this.access.require(actor, 'coordination.client.change', access);
      this.access.requireActive(access.project);
      await this.refuseDemotingTheCoordinator(manager, id, userId);
      await manager.query(
        `DELETE FROM project_assignments WHERE project_id = $1 AND user_id = $2`,
        [id, userId],
      );
      await this.projectLog.record(
        manager,
        id,
        actor,
        'permission',
        'Client viewer removed',
      );
      return this.view.build(manager, actor, access.project);
    });
  }

  /** Only the Limeira master cancels; a cancelled project is also archived and accepts no more actions (spec RN-PRJ-04). */
  cancel(actor: Actor, id: string, reason: string): Promise<ProjectResponse> {
    return this.transactions.run(async (manager) => {
      const access = await this.access.lock(manager, actor, id);
      this.access.require(actor, 'project.cancel', access);
      this.access.requireActive(access.project);
      const names: { name: string }[] = await manager.query(
        `SELECT name FROM users WHERE id = $1`,
        [actor.id],
      );
      const at = this.clock.now().toISOString();
      access.project.cancelled = {
        at,
        by: actor.id,
        byName: names[0]?.name ?? '',
        reason,
      };
      access.project.archived = { at, reason: 'cancelled', by: actor.id };
      await manager.save(access.project);
      await this.projectLog.record(
        manager,
        id,
        actor,
        'decision',
        `Project cancelled: ${reason}`,
      );
      await this.audit.record(manager, {
        type: 'project.cancelled',
        summary: 'Project cancelled',
        entity: 'project',
        entityId: id,
        clientId: access.project.clientId,
      });
      return this.view.build(manager, actor, access.project);
    });
  }

  /** The project log, newest first; keyset by id. */
  async log(
    actor: Actor,
    id: string,
    query: PageQuery,
  ): Promise<Page<LogEntryResponse>> {
    await this.access.load(actor, id);
    const after = decodeCursor(query.cursor);
    const rows: {
      id: string;
      at: Date;
      side: string;
      who: string;
      kind: string;
      text: string;
    }[] = await this.dataSource.query(
      `SELECT id::text, at, side, who, kind, text FROM project_log
          WHERE project_id = $1 AND ($2::bigint IS NULL OR id < $2::bigint)
          ORDER BY id DESC LIMIT $3`,
      [id, after?.id ?? null, query.limit + 1],
    );
    const page = toPage(rows, query.limit, (row) => ({
      sortKey: row.at.toISOString(),
      id: row.id,
    }));
    return {
      ...page,
      items: page.items.map((row) => {
        const entry = new LogEntryResponse();
        entry.id = Number(row.id);
        entry.at = row.at.toISOString();
        entry.side = row.side;
        entry.who = row.who;
        entry.kind = row.kind;
        entry.text = row.text;
        return entry;
      }),
    };
  }

  /** Suggested code: the highest numeric code plus one (spec RN-CTR-10). */
  private async nextCode(manager: EntityManager): Promise<string> {
    const rows: { next: string }[] = await manager.query(
      `SELECT (coalesce(max(id::integer), 99) + 1)::text AS next FROM projects`,
    );
    return rows[0]?.next ?? '100';
  }

  private async requirePerson(
    manager: EntityManager,
    userId: string,
    side: 'limeira' | 'client',
    clientId: string | null,
    field: string,
    coordinator = true,
  ): Promise<void> {
    const rows: {
      side: string;
      role: string;
      active: boolean;
      client_id: string | null;
    }[] = await manager.query(
      `SELECT side, role, active, client_id FROM users WHERE id = $1`,
      [userId],
    );
    const person = rows[0];
    const eligible =
      person !== undefined &&
      person.active &&
      person.side === side &&
      person.client_id === clientId &&
      (!coordinator || person.role === 'master' || person.role === 'staff');
    if (!eligible) {
      throw invalid(field, 'not_eligible');
    }
  }

  private async refuseDemotingTheCoordinator(
    manager: EntityManager,
    projectId: string,
    userId: string,
  ): Promise<void> {
    const rows: { n: string }[] = await manager.query(
      `SELECT count(*) AS n FROM project_assignments WHERE project_id = $1 AND user_id = $2 AND role = 'coord'`,
      [projectId, userId],
    );
    if (Number(rows[0]?.n ?? '0') > 0) {
      throw new DomainError('conflict', { rule: 'RN-CAD-06' });
    }
  }
}
