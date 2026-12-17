import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService, nextBusinessId } from '@database';
import {
  Actor,
  Clock,
  RULES,
  addBusinessDays,
  splitInstallments,
} from '@domain';
import { OutboxService } from '@infra';
import {
  ApproveProposalDto,
  ProposalEntity,
  ProposalsService,
  commercialRecipients,
} from '@proposals';
import type { EntityManager } from 'typeorm';
import { ContractResponse } from '../dto/contract-response.dto';
import { ChargeEntity } from '../entities/charge.entity';
import { ContractEntity } from '../entities/contract.entity';
import { InstallmentEntity } from '../entities/installment.entity';
import { ContractViewService } from './contract-view.service';
import { PaymentGateway } from './payment-gateway';

export const CONTRACT_EMAIL = 'contract.email';

/** Approval of a proposal and the whole life of its contracting up to the project start. */
@Injectable()
export class ContractingService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly transactions: TransactionService,
    private readonly proposals: ProposalsService,
    private readonly view: ContractViewService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly clock: Clock,
    private readonly gateway: PaymentGateway,
  ) {}

  /**
   * Approving the proposal and opening the contract is one transaction: the value
   * and the three installments are computed here and frozen (spec RN-PRO-10, RN-FIN-08).
   */
  approve(
    actor: Actor,
    id: string,
    input: ApproveProposalDto,
  ): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      await this.refuseWhileUnpaid(manager, actor, id, false);
      const { proposal, valueCents } = await this.proposals.approve(
        manager,
        actor,
        id,
        input,
      );
      const contract = manager.getRepository(ContractEntity).create({
        proposalId: id,
        valueCents,
        percentages: [...RULES.installmentPercentages],
        sendDueOn: addBusinessDays(
          this.clock.today(),
          RULES.contractSendBusinessDays,
        ),
        sentAt: null,
        signatureDueOn: null,
        signedAt: null,
        changeRequest: null,
        mode: 'manual',
      });
      await manager.save(contract);
      const values = splitInstallments(
        valueCents,
        RULES.installmentPercentages,
      );
      await manager.save(
        values.map((value, index) =>
          manager.getRepository(InstallmentEntity).create({
            proposalId: id,
            n: index + 1,
            percentage: RULES.installmentPercentages[index] ?? 0,
            valueCents: value,
            releasedAt: null,
            paidAt: null,
            method: null,
          }),
        ),
      );
      await this.audit.record(manager, {
        type: 'contract.created',
        summary: 'Contracting opened',
        entity: 'contract',
        entityId: id,
        clientId: proposal.clientId,
        details: { valueCents },
      });
      return this.view.build(manager, proposal);
    });
  }

  /** The contracting of a proposal the actor can see; "not found" otherwise. */
  async get(actor: Actor, id: string): Promise<ContractResponse> {
    const proposal = await this.proposals.visible(actor, id);
    return this.view.build(this.dataSource.manager, proposal);
  }

  /** Limeira master cancels the contracting; the reason is mandatory (spec RN-CTR-09). */
  cancel(actor: Actor, id: string, reason: string): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.openContracting(manager, actor, id);
      proposal.contractingCancelled = {
        at: this.clock.now().toISOString(),
        by: actor.id,
        reason,
      };
      await manager.save(proposal);
      await this.audit.record(manager, {
        type: 'contract.cancelled',
        summary: 'Contracting cancelled',
        entity: 'contract',
        entityId: id,
        clientId: proposal.clientId,
      });
      await this.notify(manager, proposal, 'cancelled', { reason });
      return this.view.build(manager, proposal);
    });
  }

  /**
   * Locks the proposal and checks the contracting is still open: approved,
   * not cancelled, project not started. Every contracting command starts here.
   */
  async openContracting(
    manager: EntityManager,
    actor: Actor,
    id: string,
  ): Promise<ProposalEntity> {
    const proposal = await this.proposals.lock(manager, actor, id);
    if (proposal.status !== 'approved') {
      throw new DomainError('conflict', { rule: 'RN-CTR-01' });
    }
    if (proposal.contractingCancelled !== null) {
      throw new DomainError('conflict', { rule: 'RN-CTR-09' });
    }
    if (proposal.projectId !== null) {
      throw new DomainError('conflict', { rule: 'RN-CTR-10' });
    }
    return proposal;
  }

  /**
   * The proposal for a payment command: unlike the contracting commands it
   * stays open after the project starts, because installments 2 and 3 are paid
   * during the project (spec RN-FIN-01, RN-FIN-05).
   */
  async openForPayment(
    manager: EntityManager,
    actor: Actor,
    id: string,
  ): Promise<ProposalEntity> {
    const proposal = await this.proposals.lock(manager, actor, id);
    if (proposal.status !== 'approved') {
      throw new DomainError('conflict', { rule: 'RN-CTR-01' });
    }
    if (proposal.contractingCancelled !== null) {
      throw new DomainError('conflict', { rule: 'RN-CTR-09' });
    }
    return proposal;
  }

  /**
   * A client with a released, unpaid installment in an archived project cannot
   * approve proposals, and Limeira cannot send it contracts, unless that contract's
   * first installment is already paid (spec RN-FIN-04).
   */
  async refuseWhileUnpaid(
    manager: EntityManager,
    actor: Actor,
    proposalId: string,
    exceptFirstPaid: boolean,
  ): Promise<void> {
    const proposal = await this.proposals.lock(manager, actor, proposalId);
    if (exceptFirstPaid) {
      const paid: { n: string }[] = await manager.query(
        `SELECT count(*) AS n FROM installments WHERE proposal_id = $1 AND n = 1 AND paid_at IS NOT NULL`,
        [proposalId],
      );
      if (Number(paid[0]?.n ?? '0') > 0) {
        return;
      }
    }
    const open: { n: string }[] = await manager.query(
      `SELECT count(*) AS n FROM installments i
         JOIN proposals p ON p.id = i.proposal_id
         JOIN projects pr ON pr.id = p.project_id
        WHERE p.client_id = $1 AND pr.archived IS NOT NULL
          AND i.released_at IS NOT NULL AND i.paid_at IS NULL`,
      [proposal.clientId],
    );
    if (Number(open[0]?.n ?? '0') > 0) {
      throw new DomainError('conflict', { rule: 'RN-FIN-04' });
    }
  }

  async lockContract(
    manager: EntityManager,
    proposalId: string,
  ): Promise<ContractEntity> {
    const contract = await manager
      .getRepository(ContractEntity)
      .createQueryBuilder('contract')
      .setLock('pessimistic_write')
      .where('contract.proposalId = :proposalId', { proposalId })
      .getOne();
    if (contract === null) {
      throw new DomainError('not_found');
    }
    return contract;
  }

  /** Releases an installment and issues its charge, due in 3 business days (spec RN-FIN-01, RN-FIN-02). */
  async release(
    manager: EntityManager,
    proposal: ProposalEntity,
    n: number,
  ): Promise<void> {
    const installment = await manager
      .getRepository(InstallmentEntity)
      .findOneByOrFail({ proposalId: proposal.id, n });
    installment.releasedAt = this.clock.now();
    await manager.save(installment);
    const today = this.clock.today();
    const chargeId = await nextBusinessId(
      manager,
      'charge',
      'COB',
      Number(today.slice(0, 4)),
    );
    const dueOn = addBusinessDays(today, RULES.paymentBusinessDays);
    const details = this.gateway.issue({
      id: chargeId,
      valueCents: installment.valueCents,
      dueOn,
    });
    const charge = manager.getRepository(ChargeEntity).create({
      id: chargeId,
      proposalId: proposal.id,
      installmentN: n,
      valueCents: installment.valueCents,
      issuedAt: this.clock.now(),
      dueOn,
      ...details,
      replacesId: null,
      cancelledAt: null,
    });
    await manager.save(charge);
    await this.audit.record(manager, {
      type: 'installment.released',
      summary: `Installment ${n} released`,
      entity: 'installment',
      entityId: `${proposal.id}/${n}`,
      clientId: proposal.clientId,
      details: { chargeId: charge.id, valueCents: installment.valueCents },
    });
    await this.notify(manager, proposal, 'installment_released', {
      n,
      chargeId: charge.id,
    });
  }

  /** Queues the e-mail of a contracting event to the client's commercial people. */
  async notify(
    manager: EntityManager,
    proposal: ProposalEntity,
    event: string,
    extra: { readonly [key: string]: string | number } = {},
  ): Promise<void> {
    await this.outbox.enqueue(manager, CONTRACT_EMAIL, {
      event,
      proposalId: proposal.id,
      clientId: proposal.clientId,
      to: await commercialRecipients(manager, proposal.clientId),
      ...extra,
    });
  }
}
