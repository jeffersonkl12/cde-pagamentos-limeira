import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Clock, addDays, toBusinessDate, waitedBusinessDays } from '@domain';
import type { ApprovalPhase, BusinessDate, Interval } from '@domain';
import { ProjectEntity } from '../entities/project.entity';

/**
 * Business days the client waited for Limeira since the current revision of a
 * phase was shared: the days a note of the phase was in Limeira's turn, merged
 * so overlapping notes count once (spec RN-PRZ-02, 18.3.3).
 */
@Injectable()
export class WaitingService {
  constructor(private readonly clock: Clock) {}

  async limeiraWait(
    manager: EntityManager,
    project: ProjectEntity,
    phase: ApprovalPhase,
  ): Promise<number> {
    const sharedOn = await this.sharedOn(manager, project.id, phase);
    if (sharedOn === null) {
      return 0;
    }
    const today = this.clock.today();
    const intervals = await this.limeiraIntervals(
      manager,
      project.id,
      phase,
      today,
    );
    return waitedBusinessDays(intervals, sharedOn, addDays(today, 1));
  }

  /** Business days, from `from` through today, in which a note of the phase waited for Limeira. */
  async waitedSince(
    manager: EntityManager,
    projectId: string,
    phase: ApprovalPhase,
    from: BusinessDate,
  ): Promise<number> {
    const today = this.clock.today();
    const intervals = await this.limeiraIntervals(
      manager,
      projectId,
      phase,
      today,
    );
    return waitedBusinessDays(intervals, from, addDays(today, 1));
  }

  /** The day the revision now waiting for the client was shared. */
  private async sharedOn(
    manager: EntityManager,
    projectId: string,
    phase: ApprovalPhase,
  ): Promise<BusinessDate | null> {
    const rows: { shared_on: string | null }[] =
      phase === 'executive'
        ? await manager.query(
            `SELECT max(issued_on)::text AS shared_on FROM sheet_sets WHERE project_id = $1`,
            [projectId],
          )
        : await manager.query(
            `SELECT max(shared_on)::text AS shared_on FROM model_revisions
              WHERE project_id = $1 AND phase = $2 AND state = 'shared'`,
            [projectId, phase],
          );
    return rows[0]?.shared_on ?? null;
  }

  /** Every stretch in which a note of the phase waited for Limeira. */
  async limeiraIntervals(
    manager: EntityManager,
    projectId: string,
    phase: ApprovalPhase,
    today: BusinessDate,
  ): Promise<Interval[]> {
    const notes: {
      id: string;
      created_at: Date;
      from_limeira: boolean;
      closed_at: Date | null;
    }[] = await manager.query(
      `SELECT id, created_at, from_limeira, closed_at FROM notes WHERE project_id = $1 AND phase = $2`,
      [projectId, phase],
    );
    const intervals: Interval[] = [];
    for (const note of notes) {
      const replies: { at: Date; side: string }[] = await manager.query(
        `SELECT at, side FROM note_replies WHERE note_id = $1 ORDER BY ord`,
        [note.id],
      );
      // The ball is with Limeira from a client message until Limeira answers.
      let waitingSince: Date | null = note.from_limeira
        ? null
        : note.created_at;
      for (const reply of replies) {
        if (reply.side === 'client' && waitingSince === null) {
          waitingSince = reply.at;
        } else if (reply.side === 'limeira' && waitingSince !== null) {
          intervals.push({
            from: toBusinessDate(waitingSince),
            to: toBusinessDate(reply.at),
          });
          waitingSince = null;
        }
      }
      if (waitingSince !== null) {
        const end =
          note.closed_at === null
            ? addDays(today, 1)
            : toBusinessDate(note.closed_at);
        intervals.push({ from: toBusinessDate(waitingSince), to: end });
      }
    }
    return intervals;
  }
}
