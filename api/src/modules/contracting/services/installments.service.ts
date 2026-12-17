import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import { Actor, Clock } from '@domain';
import type { ProposalEntity } from '@proposals';
import { ContractResponse } from '../dto/contract-response.dto';
import { InstallmentEntity } from '../entities/installment.entity';
import { PaymentReceiptEntity } from '../entities/payment-receipt.entity';
import { ContractViewService } from './contract-view.service';
import { ContractingService } from './contracting.service';

const INSTALLMENT_COUNT = 3;

/** Receipts and payments of the installments (spec RF-FIN, RN-FIN-01..09). */
@Injectable()
export class InstallmentsService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly contracting: ContractingService,
    private readonly view: ContractViewService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** A client master or finance person says the installment was paid and attaches a note (spec RN-FIN-05). */
  submitReceipt(
    actor: Actor,
    id: string,
    n: number,
    note: string | undefined,
  ): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.contracting.openForPayment(
        manager,
        actor,
        id,
      );
      const installment = await this.payable(manager, id, n);
      const pending = await manager
        .getRepository(PaymentReceiptEntity)
        .countBy({ proposalId: id, installmentN: n, status: 'sent' });
      if (pending > 0) {
        throw new DomainError('conflict', { rule: 'RN-FIN-05' });
      }
      await manager.save(
        manager.getRepository(PaymentReceiptEntity).create({
          proposalId: id,
          installmentN: installment.n,
          fileId: null,
          note: note ?? null,
          submittedBy: actor.id,
          status: 'sent',
          decidedAt: null,
          decidedBy: null,
          reason: null,
        }),
      );
      await this.audit.record(manager, {
        type: 'receipt.submitted',
        summary: `Receipt sent for installment ${n}`,
        entity: 'installment',
        entityId: `${id}/${n}`,
        clientId: proposal.clientId,
      });
      return this.view.build(manager, proposal);
    });
  }

  confirmReceipt(
    actor: Actor,
    id: string,
    n: number,
    receiptId: string,
  ): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.contracting.openForPayment(
        manager,
        actor,
        id,
      );
      const installment = await this.payable(manager, id, n);
      const receipt = await this.pendingReceipt(manager, id, n, receiptId);
      receipt.status = 'confirmed';
      receipt.decidedAt = this.clock.now();
      receipt.decidedBy = actor.id;
      await manager.save(receipt);
      await this.settle(manager, proposal, installment, 'receipt');
      return this.view.build(manager, proposal);
    });
  }

  returnReceipt(
    actor: Actor,
    id: string,
    n: number,
    receiptId: string,
    reason: string,
  ): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.contracting.openForPayment(
        manager,
        actor,
        id,
      );
      await this.payable(manager, id, n);
      const receipt = await this.pendingReceipt(manager, id, n, receiptId);
      receipt.status = 'returned';
      receipt.decidedAt = this.clock.now();
      receipt.decidedBy = actor.id;
      receipt.reason = reason;
      await manager.save(receipt);
      await this.audit.record(manager, {
        type: 'receipt.returned',
        summary: `Receipt of installment ${n} returned`,
        entity: 'installment',
        entityId: `${id}/${n}`,
        clientId: proposal.clientId,
      });
      await this.contracting.notify(manager, proposal, 'receipt_returned', {
        n,
        reason,
      });
      return this.view.build(manager, proposal);
    });
  }

  /** Limeira records a payment that did not come with a receipt (the `manual` payment adapter). */
  markPaid(actor: Actor, id: string, n: number): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.contracting.openForPayment(
        manager,
        actor,
        id,
      );
      const installment = await this.payable(manager, id, n);
      const pending = await manager
        .getRepository(PaymentReceiptEntity)
        .findBy({ proposalId: id, installmentN: n, status: 'sent' });
      for (const receipt of pending) {
        receipt.status = 'confirmed';
        receipt.decidedAt = this.clock.now();
        receipt.decidedBy = actor.id;
        await manager.save(receipt);
      }
      await this.settle(manager, proposal, installment, 'manual');
      return this.view.build(manager, proposal);
    });
  }

  /** The installment exists, was released and is not paid yet (spec RN-FIN-01, RN-FIN-06). */
  private async payable(
    manager: EntityManager,
    proposalId: string,
    n: number,
  ): Promise<InstallmentEntity> {
    if (!Number.isInteger(n) || n < 1 || n > INSTALLMENT_COUNT) {
      throw new DomainError('not_found');
    }
    const installment = await manager
      .getRepository(InstallmentEntity)
      .createQueryBuilder('installment')
      .setLock('pessimistic_write')
      .where('installment.proposalId = :proposalId AND installment.n = :n', {
        proposalId,
        n,
      })
      .getOne();
    if (installment === null) {
      throw new DomainError('not_found');
    }
    if (installment.releasedAt === null) {
      throw new DomainError('conflict', { rule: 'RN-FIN-01' });
    }
    if (installment.paidAt !== null) {
      throw new DomainError('conflict', { rule: 'RN-FIN-06' });
    }
    return installment;
  }

  private async pendingReceipt(
    manager: EntityManager,
    proposalId: string,
    n: number,
    receiptId: string,
  ): Promise<PaymentReceiptEntity> {
    const receipt = await manager
      .getRepository(PaymentReceiptEntity)
      .createQueryBuilder('receipt')
      .setLock('pessimistic_write')
      .where(
        'receipt.id::text = :receiptId AND receipt.proposalId = :proposalId AND receipt.installmentN = :n',
        {
          receiptId,
          proposalId,
          n,
        },
      )
      .getOne();
    if (receipt === null) {
      throw new DomainError('not_found');
    }
    if (receipt.status !== 'sent') {
      throw new DomainError('conflict', { rule: 'RN-FIN-05' });
    }
    return receipt;
  }

  private async settle(
    manager: EntityManager,
    proposal: ProposalEntity,
    installment: InstallmentEntity,
    method: 'receipt' | 'manual',
  ): Promise<void> {
    installment.paidAt = this.clock.now();
    installment.method = method;
    await manager.save(installment);
    await this.audit.record(manager, {
      type: 'installment.paid',
      summary: `Installment ${installment.n} paid`,
      entity: 'installment',
      entityId: `${proposal.id}/${installment.n}`,
      clientId: proposal.clientId,
      details: { method, valueCents: installment.valueCents },
    });
    await this.contracting.notify(manager, proposal, 'installment_paid', {
      n: installment.n,
    });
    if (installment.n === 2) {
      await this.startExecutiveStage(manager, proposal.id);
    }
  }

  /**
   * Paying installment 2 frees the executive stage: if the basic stage was
   * already approved, the executive stage really starts today (spec RN-FIN-05).
   */
  private async startExecutiveStage(
    manager: EntityManager,
    proposalId: string,
  ): Promise<void> {
    await manager.query(
      `UPDATE project_stages s SET real_start_on = $2
         FROM projects p
        WHERE p.proposal_id = $1 AND s.project_id = p.id AND s.phase = 'executive'
          AND s.real_start_on IS NULL
          AND EXISTS (SELECT 1 FROM project_stages b
                       WHERE b.project_id = p.id AND b.phase = 'basic' AND b.real_end_on IS NOT NULL)`,
      [proposalId, this.clock.today()],
    );
  }
}
