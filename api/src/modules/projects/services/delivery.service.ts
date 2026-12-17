import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { TransactionService } from '@database';
import { BusinessDate, Clock, PLAN_DISCIPLINES, RULES } from '@domain';
import type { ProjectEntity } from '../entities/project.entity';
import { ProjectLogService } from './project-log.service';
import { ProjectNotifierService } from './project-notifier.service';

/** Whoever archives on their own account (the routine) is recorded as this. */
export const SYSTEM_ACTOR = 'system';

/**
 * The final delivery and the archiving of a project (spec RN-ARQ-01..04).
 * The delivery date is written by the server the moment the last file is
 * published, never by the front end (spec [G-04]). Every method runs inside
 * the caller's transaction, with the project row locked.
 */
@Injectable()
export class DeliveryService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly projectLog: ProjectLogService,
    private readonly notifier: ProjectNotifierService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /**
   * Complete delivery = executive approved, an A2 set for every discipline of
   * the plan, and no pending complementary document (spec RN-ARQ-01). The
   * time is that of the last file, which is the moment this runs and finds it complete.
   */
  async refresh(manager: EntityManager, project: ProjectEntity): Promise<void> {
    if (project.fullDeliveryAt !== null || project.cancelled !== null) {
      return;
    }
    const rows: { executive: boolean; a2: string; pending: string }[] =
      await manager.query(
        `SELECT
           coalesce((SELECT approved_at IS NOT NULL FROM project_phases
                      WHERE project_id = $1 AND phase = 'executive'), false) AS executive,
           (SELECT count(DISTINCT discipline) FROM sheet_sets
             WHERE project_id = $1 AND state = 'A2' AND discipline = ANY($2)) AS a2,
           (SELECT count(*) FROM (
              SELECT DISTINCT ON (code) pending FROM documents
               WHERE project_id = $1 AND doc_group = 'complementary' ORDER BY code, rev DESC) latest
             WHERE pending) AS pending`,
        [project.id, [...PLAN_DISCIPLINES[project.plan]]],
      );
    const facts = rows[0];
    const complete =
      facts !== undefined &&
      facts.executive &&
      Number(facts.a2) === PLAN_DISCIPLINES[project.plan].length &&
      Number(facts.pending) === 0;
    if (!complete) {
      return;
    }
    const now = this.clock.now();
    await manager.query(
      `UPDATE projects SET full_delivery_at = $2 WHERE id = $1`,
      [project.id, now],
    );
    project.fullDeliveryAt = now;
    await this.projectLog.record(
      manager,
      project.id,
      null,
      'publication',
      'Final delivery complete',
    );
    await this.audit.record(manager, {
      type: 'project.delivery_complete',
      summary: 'Final delivery complete',
      entity: 'project',
      entityId: project.id,
      clientId: project.clientId,
    });
    await this.notifier.toClient(manager, project, 'delivery_complete');
  }

  /**
   * The client confirmed the download of every final file: the project is
   * archived (spec RN-ARQ-02 a). Returns whether it was archived now.
   */
  async archiveByDownloads(
    manager: EntityManager,
    project: ProjectEntity,
    actorId: string,
  ): Promise<boolean> {
    if (
      project.fullDeliveryAt === null ||
      project.archived !== null ||
      project.cancelled !== null
    ) {
      return false;
    }
    const rows: { missing: string; total: string }[] = await manager.query(
      `WITH final AS (
         SELECT h.file_id AS id FROM sheet_sets s JOIN sheets h ON h.set_id = s.id
          WHERE s.project_id = $1 AND s.state = 'A2' AND h.file_id IS NOT NULL
         UNION
         SELECT df.file_id FROM documents d JOIN document_files df ON df.document_id = d.id
          WHERE d.project_id = $1 AND d.doc_group = 'complementary'
            AND d.rev = (SELECT max(rev) FROM documents WHERE project_id = d.project_id AND code = d.code)
       )
       SELECT count(*) FILTER (WHERE NOT EXISTS (
                SELECT 1 FROM project_queries q JOIN users u ON u.id = q.user_id
                 WHERE q.project_id = $1 AND q.kind = 'downloaded' AND q.key = final.id::text AND u.side = 'client'
              )) AS missing,
              count(*) AS total
         FROM final`,
      [project.id],
    );
    const counts = rows[0];
    if (
      counts === undefined ||
      Number(counts.total) === 0 ||
      Number(counts.missing) > 0
    ) {
      return false;
    }
    await this.archive(manager, project, 'downloads', actorId);
    return true;
  }

  /** The daily routine: archives projects 60 days after the final delivery (spec RN-ARQ-02 b). */
  async archiveExpired(
    today: BusinessDate = this.clock.today(),
  ): Promise<string[]> {
    const due: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM projects
        WHERE archived IS NULL AND cancelled IS NULL AND full_delivery_at IS NOT NULL
          AND (full_delivery_at AT TIME ZONE 'America/Sao_Paulo')::date + $2::int <= $1::date
        ORDER BY id`,
      [today, RULES.archiveAfterDays],
    );
    const archived: string[] = [];
    for (const row of due) {
      const done = await this.transactions.run(async (manager) => {
        const locked: ProjectEntity[] = await manager.query(
          `SELECT id, client_id AS "clientId", coord_limeira_id AS "coordLimeiraId" FROM projects
            WHERE id = $1 AND archived IS NULL AND cancelled IS NULL FOR UPDATE`,
          [row.id],
        );
        const project = locked[0];
        if (project === undefined) {
          return false;
        }
        await this.archive(manager, project, 'deadline', SYSTEM_ACTOR);
        return true;
      });
      if (done) {
        archived.push(row.id);
      }
    }
    return archived;
  }

  private async archive(
    manager: EntityManager,
    project: ProjectEntity,
    reason: 'deadline' | 'downloads',
    by: string,
  ): Promise<void> {
    const at = this.clock.now().toISOString();
    await manager.query(
      `UPDATE projects SET archived = $2::jsonb WHERE id = $1`,
      [project.id, JSON.stringify({ at, reason, by })],
    );
    project.archived = { at, reason, by };
    const summary =
      reason === 'downloads'
        ? 'Project archived: every final file was downloaded'
        : `Project archived ${RULES.archiveAfterDays} days after the final delivery`;
    await this.projectLog.record(manager, project.id, null, 'update', summary);
    await this.audit.record(manager, {
      type: 'project.archived',
      summary,
      entity: 'project',
      entityId: project.id,
      clientId: project.clientId,
      details: { reason },
    });
    if (reason === 'deadline') {
      // The reminder to the client master and coordinator (spec RN-ARQ-02 b).
      await this.notifier.toClient(manager, project, 'project_archived', {
        days: RULES.archiveAfterDays,
      });
    }
  }
}
