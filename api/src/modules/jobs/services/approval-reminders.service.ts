import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { Clock, approvalDeadline, deadlineReminder } from '@domain';
import type { ApprovalPhase, BusinessDate } from '@domain';
import { TransactionService } from '@database';
import { NoticesService } from '@notifications';
import { ProjectNotifierService, WaitingService } from '@projects';
import { ProjectEntity } from '@projects';
import { PhasesService } from '@stages';

interface Candidate {
  project_id: string;
  phase: ApprovalPhase;
  base_due: string;
}

export interface ReminderReport {
  readonly checked: number;
  readonly sent: number;
}

/**
 * Reminders for the client's approval deadline (spec RN-PRZ-05): two business
 * days ahead, on the day and every 3 business days while overdue, to the
 * client's master and the project's coordinator. No reminder while the ball is
 * with Limeira (an open note waiting for Limeira, or adjustments requested):
 * the client would be pressed for something Limeira owes. Each reminder is
 * sent once, so running the job twice in a day is harmless.
 */
@Injectable()
export class ApprovalRemindersService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly phases: PhasesService,
    private readonly waiting: WaitingService,
    private readonly notifier: ProjectNotifierService,
    private readonly notices: NoticesService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async run(today: BusinessDate = this.clock.today()): Promise<ReminderReport> {
    const candidates: Candidate[] = await this.dataSource.query(
      `SELECT pp.project_id, pp.phase, pp.approval_due_on::text AS base_due
         FROM project_phases pp JOIN projects p ON p.id = pp.project_id
        WHERE pp.approved_at IS NULL AND pp.approval_due_on IS NOT NULL
          AND p.archived IS NULL AND p.cancelled IS NULL
        ORDER BY pp.project_id, pp.phase`,
    );
    let sent = 0;
    for (const candidate of candidates) {
      const done = await this.transactions.run((manager) =>
        this.remind(manager, candidate, today),
      );
      if (done) {
        sent += 1;
      }
    }
    return { checked: candidates.length, sent };
  }

  private async remind(
    manager: EntityManager,
    candidate: Candidate,
    today: BusinessDate,
  ): Promise<boolean> {
    const project = await manager.getRepository(ProjectEntity).findOne({
      where: { id: candidate.project_id },
      lock: { mode: 'pessimistic_write' },
    });
    if (
      project === null ||
      project.archived !== null ||
      project.cancelled !== null
    ) {
      return false;
    }
    const state = await this.phases.state(manager, project, candidate.phase);
    if (state.status !== 'in_approval') {
      return false;
    }
    const intervals = await this.waiting.limeiraIntervals(
      manager,
      project.id,
      candidate.phase,
      today,
    );
    if (intervals.some((interval) => interval.to > today)) {
      return false;
    }
    const wait = await this.waiting.limeiraWait(
      manager,
      project,
      candidate.phase,
    );
    const dueOn = approvalDeadline(candidate.base_due, 0, wait);
    const reminder = deadlineReminder(dueOn, today);
    if (reminder === null) {
      return false;
    }
    const key = `${project.id}|${candidate.phase}|${candidate.base_due}|${reminder.marker}`;
    const inserted: { key: string }[] = await manager.query(
      `INSERT INTO reminders_sent (scope, key) VALUES ('approval', $1)
       ON CONFLICT DO NOTHING RETURNING key`,
      [key],
    );
    if (inserted.length === 0) {
      return false;
    }
    await this.notifier.toClient(
      manager,
      project,
      `approval_reminder_${reminder.moment}`,
      { phase: candidate.phase, dueOn },
    );
    const params = { phase: candidate.phase, dueOn, moment: reminder.moment };
    await this.noticeClient(manager, project, params);
    if (reminder.moment === 'overdue') {
      await this.notices.publish(manager, {
        side: 'limeira',
        projectId: project.id,
        event: 'approval.overdue',
        params,
        userId: project.coordLimeiraId,
      });
    }
    await this.audit.record(manager, {
      type: 'reminder.approval',
      summary: `Approval reminder (${reminder.marker}) for the ${candidate.phase} phase`,
      entity: 'project',
      entityId: project.id,
      clientId: project.clientId,
      details: params,
    });
    return true;
  }

  /** The client's master sees it by role, the project's coordinator by name. */
  private async noticeClient(
    manager: EntityManager,
    project: ProjectEntity,
    params: { readonly [key: string]: string },
  ): Promise<void> {
    const base = {
      side: 'client',
      clientId: project.clientId,
      projectId: project.id,
      event: 'approval.reminder',
      params,
    } as const;
    await this.notices.publish(manager, { ...base, roles: ['master'] });
    const coordinators: { user_id: string }[] = await manager.query(
      `SELECT pa.user_id FROM project_assignments pa JOIN users u ON u.id = pa.user_id
        WHERE pa.project_id = $1 AND pa.role = 'coord' AND u.active AND u.role <> 'master'`,
      [project.id],
    );
    for (const row of coordinators) {
      await this.notices.publish(manager, { ...base, userId: row.user_id });
    }
  }
}
