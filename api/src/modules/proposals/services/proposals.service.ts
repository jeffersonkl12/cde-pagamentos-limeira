import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError, Page, PageQuery, decodeCursor, toPage } from '@common';
import { TransactionService, nextBusinessId } from '@database';
import {
  Actor,
  Clock,
  RULES,
  addBusinessDays,
  areaToHundredths,
  contractValueCents,
  effectiveProposalStatus,
  proposalExpiresOn,
  reaches,
  suggestedPlan,
} from '@domain';
import { isBusinessDate } from '@domain';
import { FilesService } from '@files';
import {
  ApproveProposalDto,
  RenewProposalDto,
} from '../dto/proposal-actions.dto';
import { CreateProposalDto } from '../dto/create-proposal.dto';
import { PricePerM2Dto } from '../dto/price-per-m2.dto';
import { ProposalResponse } from '../dto/proposal-response.dto';
import { ReviseProposalDto } from '../dto/revise-proposal.dto';
import { ProposalRequestEntity } from '../entities/proposal-request.entity';
import { PricePerM2, ProposalEntity } from '../entities/proposal.entity';

function prices(input: PricePerM2Dto): PricePerM2 {
  return { Lite: input.lite, Full: input.full, Ultra: input.ultra };
}

export interface Approval {
  readonly proposal: ProposalEntity;
  readonly valueCents: number;
}

@Injectable()
export class ProposalsService {
  constructor(
    @InjectRepository(ProposalEntity)
    private readonly proposals: Repository<ProposalEntity>,
    private readonly transactions: TransactionService,
    private readonly audit: AuditService,
    private readonly files: FilesService,
    private readonly clock: Clock,
  ) {}

  /** Only the Limeira master issues proposals, with or without a request (spec RN-PRO-03). */
  create(actor: Actor, input: CreateProposalDto): Promise<ProposalResponse> {
    return this.transactions.run(async (manager) => {
      const clients: { active: boolean }[] = await manager.query(
        `SELECT active FROM clients WHERE id = $1`,
        [input.clientId],
      );
      if (clients[0]?.active !== true) {
        throw new DomainError('validation_failed', {
          details: {
            fields: [{ field: 'clientId', rules: ['unknown_or_inactive'] }],
          },
        });
      }
      const today = this.clock.today();
      if (input.issuedOn !== undefined && !isBusinessDate(input.issuedOn)) {
        throw new DomainError('validation_failed', {
          details: { fields: [{ field: 'issuedOn', rules: ['invalid_date'] }] },
        });
      }

      let request: ProposalRequestEntity | null = null;
      if (input.requestId !== undefined) {
        request = await manager
          .getRepository(ProposalRequestEntity)
          .createQueryBuilder('request')
          .setLock('pessimistic_write')
          .where('request.id = :id', { id: input.requestId })
          .getOne();
        if (request === null || request.clientId !== input.clientId) {
          throw new DomainError('validation_failed', {
            details: { fields: [{ field: 'requestId', rules: ['unknown'] }] },
          });
        }
        if (request.proposalId !== null || request.outOfScope !== null) {
          throw new DomainError('conflict', { rule: 'RN-PRO-03' });
        }
      }

      const id = await nextBusinessId(
        manager,
        'proposal',
        'PROP',
        Number(today.slice(0, 4)),
      );
      const proposal = manager.getRepository(ProposalEntity).create({
        id,
        clientId: input.clientId,
        requestId: request?.id ?? null,
        worksite: input.worksite,
        location: input.location,
        areaHundredths: areaToHundredths(input.areaM2),
        issuedOn: input.issuedOn ?? today,
        validityDays: input.validityDays ?? RULES.defaultProposalValidityDays,
        defaultPlan:
          input.defaultPlan ??
          (request === null ? 'Full' : suggestedPlan(request.disciplines)),
        pricePerM2Cents: prices(input.pricePerM2Cents),
        revision: 0,
        status: 'open',
        plan: null,
        approvedAt: null,
        approvedBy: null,
        approvalNotes: null,
        adjustmentsReason: null,
        adjustmentsAt: null,
        adjustmentsBy: null,
        newVersionDue: null,
        doNotPester: null,
        contractingCancelled: null,
        projectId: null,
        htmlFileId: null,
        content: input.content ?? {},
        message: input.message ?? null,
        createdBy: actor.id,
      });
      await manager.save(proposal);
      if (request !== null) {
        await manager.update(ProposalRequestEntity, request.id, {
          proposalId: id,
        });
      }
      await this.audit.record(manager, {
        type: 'proposal.created',
        summary: 'Proposal issued',
        entity: 'proposal',
        entityId: id,
        clientId: input.clientId,
      });
      return this.present(
        await manager.getRepository(ProposalEntity).findOneByOrFail({ id }),
      );
    });
  }

  async list(actor: Actor, query: PageQuery): Promise<Page<ProposalResponse>> {
    const after = decodeCursor(query.cursor);
    const builder = this.proposals
      .createQueryBuilder('proposal')
      .orderBy('proposal.createdAt', 'DESC')
      .addOrderBy('proposal.id', 'DESC')
      .limit(query.limit + 1);
    if (actor.side === 'client') {
      builder.where('proposal.clientId = :clientId', {
        clientId: actor.clientId,
      });
    }
    if (after !== undefined) {
      builder.andWhere(
        '(proposal.createdAt, proposal.id) < (:sortKey, :id)',
        after,
      );
    }
    const page = toPage(await builder.getMany(), query.limit, (row) => ({
      sortKey: row.createdAt.toISOString(),
      id: row.id,
    }));
    return { ...page, items: page.items.map((row) => this.present(row)) };
  }

  async get(actor: Actor, id: string): Promise<ProposalResponse> {
    return this.present(await this.visible(actor, id));
  }

  /** The proposal, or "not found" when it does not exist or belongs to another client (spec RN-VIS-01). */
  async visible(actor: Actor, id: string): Promise<ProposalEntity> {
    const proposal = await this.proposals.findOneBy({ id });
    if (proposal === null || !reaches(actor, proposal.clientId)) {
      throw new DomainError('not_found');
    }
    return proposal;
  }

  /**
   * The client master approves with the plan they chose (spec RN-PRO-05). Runs
   * inside the caller's transaction so the contracting can open atomically;
   * the value is computed here from the proposal, never taken from the client.
   */
  async approve(
    manager: EntityManager,
    actor: Actor,
    id: string,
    input: ApproveProposalDto,
  ): Promise<Approval> {
    const proposal = await this.lock(manager, actor, id);
    const status = this.effectiveStatus(proposal);
    if (status === 'expired') {
      throw new DomainError('conflict', { rule: 'RN-PRO-04' });
    }
    if (status !== 'open') {
      throw new DomainError('conflict', {
        rule: status === 'approved' ? 'RN-PRO-09' : 'RN-PRO-05',
      });
    }
    const valueCents = contractValueCents(
      proposal.areaHundredths,
      proposal.pricePerM2Cents[input.plan],
    );
    if (valueCents <= 0) {
      throw new DomainError('conflict', { rule: 'RN-PRO-10' });
    }
    proposal.status = 'approved';
    proposal.plan = input.plan;
    proposal.approvedAt = this.clock.now();
    proposal.approvedBy = actor.id;
    proposal.approvalNotes = input.notes ?? null;
    proposal.adjustmentsReason = null;
    proposal.adjustmentsAt = null;
    proposal.adjustmentsBy = null;
    proposal.newVersionDue = null;
    await manager.save(proposal);
    await this.audit.record(manager, {
      type: 'proposal.approved',
      summary: 'Proposal approved',
      entity: 'proposal',
      entityId: id,
      clientId: proposal.clientId,
      details: { plan: input.plan, valueCents },
    });
    return { proposal, valueCents };
  }

  /** The client master asks for changes; Limeira owes a new version in 2 business days (spec RN-PRO-05). */
  requestAdjustments(
    actor: Actor,
    id: string,
    reason: string,
  ): Promise<ProposalResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.lock(manager, actor, id);
      const status = this.effectiveStatus(proposal);
      if (status !== 'open') {
        throw new DomainError('conflict', {
          rule:
            status === 'approved'
              ? 'RN-PRO-09'
              : status === 'expired'
                ? 'RN-PRO-04'
                : 'RN-PRO-05',
        });
      }
      proposal.status = 'revision';
      proposal.adjustmentsReason = reason;
      proposal.adjustmentsAt = this.clock.now();
      proposal.adjustmentsBy = actor.id;
      proposal.newVersionDue = addBusinessDays(
        this.clock.today(),
        RULES.proposalRevisionBusinessDays,
      );
      await manager.save(proposal);
      await this.audit.record(manager, {
        type: 'proposal.adjustments',
        summary: 'Client asked for adjustments',
        entity: 'proposal',
        entityId: id,
        clientId: proposal.clientId,
      });
      return this.present(proposal);
    });
  }

  /** Limeira issues the next version (R01, R02…), which reopens the proposal (spec RN-PRO-06). */
  revise(
    actor: Actor,
    id: string,
    input: ReviseProposalDto,
  ): Promise<ProposalResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.lock(manager, actor, id);
      if (proposal.status === 'approved') {
        throw new DomainError('conflict', { rule: 'RN-PRO-09' });
      }
      const addressed = proposal.status === 'revision';
      proposal.worksite = input.worksite ?? proposal.worksite;
      proposal.location = input.location ?? proposal.location;
      proposal.areaHundredths =
        input.areaM2 === undefined
          ? proposal.areaHundredths
          : areaToHundredths(input.areaM2);
      proposal.validityDays = input.validityDays ?? proposal.validityDays;
      proposal.defaultPlan = input.defaultPlan ?? proposal.defaultPlan;
      proposal.pricePerM2Cents =
        input.pricePerM2Cents === undefined
          ? proposal.pricePerM2Cents
          : prices(input.pricePerM2Cents);
      proposal.content = input.content ?? proposal.content;
      proposal.message = input.message ?? proposal.message;
      proposal.revision += 1;
      if (input.htmlFileId !== undefined) {
        proposal.htmlFileId = input.htmlFileId;
        await this.attachHtml(manager, actor, proposal, input.htmlFileId);
      }
      proposal.status = 'open';
      proposal.issuedOn = this.clock.today();
      proposal.adjustmentsReason = null;
      proposal.adjustmentsAt = null;
      proposal.adjustmentsBy = null;
      proposal.newVersionDue = null;
      await manager.save(proposal);

      await manager.query(
        `INSERT INTO proposal_revisions
           (proposal_id, revision, issued_by, changes, adjustment_addressed, snapshot)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
        [
          id,
          proposal.revision,
          actor.id,
          input.changes,
          addressed,
          JSON.stringify({
            worksite: proposal.worksite,
            location: proposal.location,
            areaHundredths: proposal.areaHundredths,
            issuedOn: proposal.issuedOn,
            validityDays: proposal.validityDays,
            defaultPlan: proposal.defaultPlan,
            pricePerM2Cents: proposal.pricePerM2Cents,
            content: proposal.content,
            message: proposal.message,
          }),
        ],
      );
      await this.audit.record(manager, {
        type: 'proposal.revised',
        summary: `Proposal revised (R${String(proposal.revision).padStart(2, '0')})`,
        entity: 'proposal',
        entityId: id,
        clientId: proposal.clientId,
      });
      return this.present(proposal);
    });
  }

  /** Extends an expired proposal with the same values and scope (spec RN-PRO-07). */
  renew(
    actor: Actor,
    id: string,
    input: RenewProposalDto,
  ): Promise<ProposalResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.lock(manager, actor, id);
      if (this.effectiveStatus(proposal) !== 'expired') {
        throw new DomainError('conflict', { rule: 'RN-PRO-07' });
      }
      await manager.query(
        `INSERT INTO proposal_renewals
           (proposal_id, renewed_by, expired_on, previous_issued_on, previous_validity_days, message)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          id,
          actor.id,
          proposalExpiresOn(proposal.issuedOn, proposal.validityDays),
          proposal.issuedOn,
          proposal.validityDays,
          input.message ?? null,
        ],
      );
      proposal.issuedOn = this.clock.today();
      proposal.validityDays = input.days;
      await manager.save(proposal);
      await this.audit.record(manager, {
        type: 'proposal.renewed',
        summary: 'Proposal renewed',
        entity: 'proposal',
        entityId: id,
        clientId: proposal.clientId,
      });
      return this.present(proposal);
    });
  }

  /** While on, no alerts are sent about the proposal; only meaningful before approval (spec RN-PRO-08). */
  setDoNotPester(
    actor: Actor,
    id: string,
    active: boolean,
  ): Promise<ProposalResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.lock(manager, actor, id);
      if (proposal.status === 'approved') {
        throw new DomainError('conflict', { rule: 'RN-PRO-08' });
      }
      proposal.doNotPester = active
        ? { at: this.clock.now().toISOString(), by: actor.id }
        : null;
      await manager.save(proposal);
      await this.audit.record(manager, {
        type: 'proposal.do_not_pester',
        summary: active ? 'Alerts turned off' : 'Alerts turned on',
        entity: 'proposal',
        entityId: id,
        clientId: proposal.clientId,
      });
      return this.present(proposal);
    });
  }

  /** Locks the proposal for the rest of the transaction; "not found" when out of the actor's reach. */
  async lock(
    manager: EntityManager,
    actor: Actor,
    id: string,
  ): Promise<ProposalEntity> {
    const proposal = await manager
      .getRepository(ProposalEntity)
      .createQueryBuilder('proposal')
      .setLock('pessimistic_write')
      .where('proposal.id = :id', { id })
      .getOne();
    if (proposal === null || !reaches(actor, proposal.clientId)) {
      throw new DomainError('not_found');
    }
    return proposal;
  }

  effectiveStatus(
    proposal: ProposalEntity,
  ): ReturnType<typeof effectiveProposalStatus> {
    return effectiveProposalStatus(
      proposal.status,
      proposal.issuedOn,
      proposal.validityDays,
      this.clock.today(),
    );
  }

  /** Sets the page of the current version without issuing a new one (spec RF-PRO-04). */
  attachPage(
    actor: Actor,
    id: string,
    fileId: string,
  ): Promise<ProposalResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.lock(manager, actor, id);
      if (proposal.status === 'approved') {
        throw new DomainError('conflict', { rule: 'RN-PRO-09' });
      }
      proposal.htmlFileId = fileId;
      await this.attachHtml(manager, actor, proposal, fileId);
      await manager.save(proposal);
      await this.audit.record(manager, {
        type: 'proposal.page_attached',
        summary: 'Proposal page attached',
        entity: 'proposal',
        entityId: id,
        clientId: proposal.clientId,
      });
      return this.present(proposal);
    });
  }

  private async attachHtml(
    manager: EntityManager,
    actor: Actor,
    proposal: ProposalEntity,
    fileId: string,
  ): Promise<void> {
    await this.files.attach(manager, actor, fileId, {
      purpose: 'proposal_html',
      proposalId: proposal.id,
      linkType: 'proposal',
      linkId: `${proposal.id}/${proposal.revision}`,
    });
  }

  present(proposal: ProposalEntity): ProposalResponse {
    return ProposalResponse.from(proposal, this.clock.today());
  }
}
