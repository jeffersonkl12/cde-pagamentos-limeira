import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Clock, installmentReleasedBy, nextStage } from '@domain';
import type { ApprovalPhase } from '@domain';
import { PaymentStateService, ProjectEntity } from '@projects';

/** Closes a stage and opens the next one, recording the real dates on the server (spec RN-PRJ-02). */
@Injectable()
export class StageProgressService {
  constructor(
    private readonly payments: PaymentStateService,
    private readonly clock: Clock,
  ) {}

  /**
   * Today is the real end of the stage and the real start of the next one,
   * except the executive stage while installment 2 is unpaid: it starts when
   * the payment is confirmed (spec RN-FIN-05). Call it after the installment
   * that the phase releases has been released, so the gate is visible.
   */
  async close(
    manager: EntityManager,
    project: ProjectEntity,
    phase: ApprovalPhase,
  ): Promise<void> {
    const today = this.clock.today();
    await manager.query(
      `UPDATE project_stages SET real_end_on = $3, real_start_on = coalesce(real_start_on, start_on)
        WHERE project_id = $1 AND phase = $2 AND real_end_on IS NULL`,
      [project.id, phase, today],
    );
    const next = nextStage(phase);
    if (next === null) {
      return;
    }
    if (
      next === 'executive' &&
      (await this.payments.executiveGated(manager, project.proposalId))
    ) {
      return;
    }
    await manager.query(
      `UPDATE project_stages SET real_start_on = $3 WHERE project_id = $1 AND phase = $2 AND real_start_on IS NULL`,
      [project.id, next, today],
    );
  }

  /** The installment an approval of this phase releases, or null. */
  installmentOf(phase: ApprovalPhase): number | null {
    return installmentReleasedBy(phase);
  }
}
