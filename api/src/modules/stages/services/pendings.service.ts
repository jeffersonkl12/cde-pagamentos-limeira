import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import {
  APPROVAL_PHASES,
  Clock,
  approvalDeadline,
  installmentStatus,
} from '@domain';
import type { Actor } from '@domain';
import { ProjectAccessService, WaitingService } from '@projects';
import type { ProjectEntity } from '@projects';
import { PendingItem, PendingsResponse } from '../dto/pendings-response.dto';
import { PhasesService } from './phases.service';

interface NoteRow {
  code: string;
  phase: string;
  from_limeira: boolean;
  last_side: 'limeira' | 'client' | null;
}

interface InstallmentRow {
  n: number;
  released: boolean;
  paid: boolean;
  due_on: string | null;
  receipt: 'sent' | 'confirmed' | 'returned' | null;
}

interface DocumentRow {
  code: string;
  side: 'limeira' | 'client';
  pending: boolean;
  review: string;
  review_due_on: string | null;
}

function item(
  kind: string,
  phase: string | null,
  reference: string | null,
  dueOn: string | null,
): PendingItem {
  const pending = new PendingItem();
  pending.kind = kind;
  pending.phase = phase;
  pending.reference = reference;
  pending.dueOn = dueOn;
  return pending;
}

/**
 * Whose turn it is on a project (spec RN-PRJ-08), worked out on the server so
 * the front stops recalculating it. Derived from rows each time: nothing is stored.
 */
@Injectable()
export class PendingsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly phases: PhasesService,
    private readonly waiting: WaitingService,
    private readonly clock: Clock,
  ) {}

  async forProject(actor: Actor, id: string): Promise<PendingsResponse> {
    const { project } = await this.access.load(actor, id);
    const response = new PendingsResponse();
    response.client = [];
    response.limeira = [];
    if (project.cancelled !== null || project.archived !== null) {
      return response;
    }
    const manager = this.dataSource.manager;
    await this.approvals(manager, project, response);
    await this.notes(manager, project, response);
    await this.payments(manager, project, response);
    await this.documents(manager, project, response);
    await this.replannings(manager, project, response);
    return response;
  }

  private async approvals(
    manager: EntityManager,
    project: ProjectEntity,
    response: PendingsResponse,
  ): Promise<void> {
    const states = await this.phases.states(manager, project);
    for (const phase of APPROVAL_PHASES) {
      const state = states[phase];
      if (state.status === 'in_approval' && state.approvalDueOn !== null) {
        const wait = await this.waiting.limeiraWait(manager, project, phase);
        response.client.push(
          item(
            'approval',
            phase,
            null,
            approvalDeadline(state.approvalDueOn, 0, wait),
          ),
        );
      } else if (
        state.status === 'available' ||
        state.status === 'adjustments_requested'
      ) {
        // Limeira owes a revision, or the sheets of the executive stage.
        response.limeira.push(
          item(
            state.status === 'available' ? 'share_revision' : 'adjust_revision',
            phase,
            null,
            null,
          ),
        );
      }
    }
  }

  /** The ball is with whoever did not speak last, until the note is closed. */
  private async notes(
    manager: EntityManager,
    project: ProjectEntity,
    response: PendingsResponse,
  ): Promise<void> {
    const rows: NoteRow[] = await manager.query(
      `SELECT n.code, n.phase, n.from_limeira,
              (SELECT r.side FROM note_replies r WHERE r.note_id = n.id ORDER BY r.ord DESC LIMIT 1) AS last_side
         FROM notes n WHERE n.project_id = $1 AND n.closed_at IS NULL ORDER BY n.seq`,
      [project.id],
    );
    for (const row of rows) {
      const last = row.last_side ?? (row.from_limeira ? 'limeira' : 'client');
      const target = last === 'limeira' ? response.client : response.limeira;
      target.push(item('note', row.phase, row.code, null));
    }
  }

  private async payments(
    manager: EntityManager,
    project: ProjectEntity,
    response: PendingsResponse,
  ): Promise<void> {
    const today = this.clock.today();
    const rows: InstallmentRow[] = await manager.query(
      `SELECT i.n, (i.released_at IS NOT NULL) AS released, (i.paid_at IS NOT NULL) AS paid,
              (SELECT c.due_on::text FROM charges c WHERE c.proposal_id = i.proposal_id AND c.installment_n = i.n AND c.cancelled_at IS NULL) AS due_on,
              (SELECT r.status FROM payment_receipts r WHERE r.proposal_id = i.proposal_id AND r.installment_n = i.n ORDER BY r.submitted_at DESC LIMIT 1) AS receipt
         FROM installments i WHERE i.proposal_id = $1 ORDER BY i.n`,
      [project.proposalId],
    );
    for (const row of rows) {
      const status = installmentStatus({
        released: row.released,
        paid: row.paid,
        dueOn: row.due_on,
        latestReceipt: row.receipt,
        today,
      });
      const reference = String(row.n);
      if (status === 'receipt_sent') {
        response.limeira.push(item('receipt_review', null, reference, null));
      } else if (
        status === 'charged' ||
        status === 'overdue' ||
        status === 'receipt_returned'
      ) {
        response.client.push(item('payment', null, reference, row.due_on));
      }
    }
  }

  private async documents(
    manager: EntityManager,
    project: ProjectEntity,
    response: PendingsResponse,
  ): Promise<void> {
    const rows: DocumentRow[] = await manager.query(
      `SELECT code, side, pending, review, review_due_on::text AS review_due_on
         FROM documents WHERE project_id = $1 AND (pending OR review IN ('pending', 'returned'))
        ORDER BY code`,
      [project.id],
    );
    for (const row of rows) {
      if (row.review === 'pending') {
        response.limeira.push(
          item('document_review', null, row.code, row.review_due_on),
        );
      } else if (row.review === 'returned' && row.side === 'client') {
        response.client.push(item('returned_file', null, row.code, null));
      } else if (row.pending) {
        const target =
          row.side === 'client' ? response.client : response.limeira;
        target.push(item('document_upload', null, row.code, null));
      }
    }
  }

  private async replannings(
    manager: EntityManager,
    project: ProjectEntity,
    response: PendingsResponse,
  ): Promise<void> {
    const rows: { status: string; ack: boolean }[] = await manager.query(
      `SELECT status, (asks_acknowledgement AND acknowledgement IS NULL) AS ack
         FROM replannings WHERE project_id = $1
          AND (status = 'pending' OR (status = 'approved' AND asks_acknowledgement AND acknowledgement IS NULL))`,
      [project.id],
    );
    for (const row of rows) {
      if (row.status === 'pending') {
        response.limeira.push(item('replanning_decision', null, null, null));
      } else {
        response.client.push(
          item('replanning_acknowledgement', null, null, null),
        );
      }
    }
  }
}
