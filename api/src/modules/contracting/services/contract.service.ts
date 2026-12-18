import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { AuditService } from '@audit';
import { DomainError } from '@common';
import { TransactionService } from '@database';
import { Actor, Clock, RULES, addBusinessDays } from '@domain';
import { FilesService } from '@files';
import type { ProposalEntity } from '@proposals';
import { ContractResponse } from '../dto/contract-response.dto';
import { ContractEntity } from '../entities/contract.entity';
import { ContractViewService } from './contract-view.service';
import { ContractingService } from './contracting.service';

/** Sending, changing and signing the contract (spec RF-CTR, RN-CTR-01..08). */
@Injectable()
export class ContractService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly contracting: ContractingService,
    private readonly view: ContractViewService,
    private readonly audit: AuditService,
    private readonly files: FilesService,
    private readonly clock: Clock,
  ) {}

  /** First delivery of the contract: version 1 with its signatories (spec RN-CTR-02). */
  send(actor: Actor, id: string, fileId?: string): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.contracting.openContracting(
        manager,
        actor,
        id,
      );
      await this.contracting.refuseWhileUnpaid(manager, actor, id, true);
      const contract = await this.contracting.lockContract(manager, id);
      if (contract.sentAt !== null) {
        throw new DomainError('conflict', { rule: 'RN-CTR-02' });
      }
      await this.publishVersion(
        manager,
        proposal,
        contract,
        actor,
        1,
        null,
        fileId,
      );
      await this.audit.record(manager, {
        type: 'contract.sent',
        summary: 'Contract sent',
        entity: 'contract',
        entityId: id,
        clientId: proposal.clientId,
      });
      await this.contracting.notify(manager, proposal, 'sent', { version: 1 });
      return this.view.build(manager, proposal);
    });
  }

  /** A new version, with the reason shown to the client; answers a pending change request (spec RN-CTR-05). */
  resend(
    actor: Actor,
    id: string,
    reason: string,
    fileId?: string,
  ): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.contracting.openContracting(
        manager,
        actor,
        id,
      );
      await this.contracting.refuseWhileUnpaid(manager, actor, id, true);
      const contract = await this.contracting.lockContract(manager, id);
      this.requireSigning(contract);
      const rows: { n: number }[] = await manager.query(
        `SELECT n FROM contract_versions WHERE proposal_id = $1 AND current`,
        [id],
      );
      const next = (rows[0]?.n ?? 0) + 1;
      if (contract.changeRequest !== null) {
        await manager.query(
          `INSERT INTO contract_replies (proposal_id, change_request, replied_by, text)
           VALUES ($1, $2::jsonb, $3, $4)`,
          [id, JSON.stringify(contract.changeRequest), actor.id, reason],
        );
        contract.changeRequest = null;
      }
      await manager.query(
        `UPDATE contract_versions SET current = false WHERE proposal_id = $1 AND current`,
        [id],
      );
      await this.publishVersion(
        manager,
        proposal,
        contract,
        actor,
        next,
        reason,
        fileId,
      );
      await this.audit.record(manager, {
        type: 'contract.resent',
        summary: `Contract sent again (version ${next})`,
        entity: 'contract',
        entityId: id,
        clientId: proposal.clientId,
      });
      await this.contracting.notify(manager, proposal, 'resent', {
        version: next,
      });
      return this.view.build(manager, proposal);
    });
  }

  /** The client master asks for a change instead of signing (spec RN-CTR-04). */
  requestChange(
    actor: Actor,
    id: string,
    text: string,
  ): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.contracting.openContracting(
        manager,
        actor,
        id,
      );
      const contract = await this.contracting.lockContract(manager, id);
      this.requireSigning(contract);
      this.requireWithinDeadline(contract);
      if (contract.changeRequest !== null) {
        throw new DomainError('conflict', { rule: 'RN-CTR-04' });
      }
      contract.changeRequest = {
        at: this.clock.now().toISOString(),
        by: actor.id,
        text,
      };
      await manager.save(contract);
      await this.audit.record(manager, {
        type: 'contract.change_requested',
        summary: 'Client asked for a change in the contract',
        entity: 'contract',
        entityId: id,
        clientId: proposal.clientId,
      });
      return this.view.build(manager, proposal);
    });
  }

  /**
   * Limeira records that a signatory signed. With the `manual` adapter the
   * signing happens outside the system. The first installment is released
   * when the last signatory has signed (spec RN-CTR-07, RN-FIN-01).
   */
  confirmSignature(
    actor: Actor,
    id: string,
    signatoryId: string,
  ): Promise<ContractResponse> {
    return this.transactions.run(async (manager) => {
      const proposal = await this.contracting.openContracting(
        manager,
        actor,
        id,
      );
      const contract = await this.contracting.lockContract(manager, id);
      this.requireSigning(contract);
      this.requireWithinDeadline(contract);
      if (contract.changeRequest !== null) {
        throw new DomainError('conflict', { rule: 'RN-CTR-04' });
      }
      const rows: { id: string; signed_at: Date | null; valid: boolean }[] =
        await manager.query(
          `SELECT s.id, s.signed_at,
                (u.active AND (s.side = 'limeira' OR u.role = 'master')) AS valid
           FROM contract_signatories s
           JOIN users u ON u.id = s.user_id
          WHERE s.proposal_id = $1 AND s.id::text = $2
            AND s.version_n = (SELECT n FROM contract_versions WHERE proposal_id = $1 AND current)`,
          [id, signatoryId],
        );
      const signatory = rows[0];
      if (signatory === undefined) {
        throw new DomainError('not_found');
      }
      if (signatory.signed_at !== null) {
        throw new DomainError('conflict', { rule: 'RN-CTR-07' });
      }
      if (!signatory.valid) {
        throw new DomainError('conflict', { rule: 'RN-CTR-06' });
      }
      await manager.query(
        `UPDATE contract_signatories SET signed_at = $2 WHERE id = $1`,
        [signatory.id, this.clock.now()],
      );
      await this.audit.record(manager, {
        type: 'contract.signature_confirmed',
        summary: 'Signature confirmed',
        entity: 'contract',
        entityId: id,
        clientId: proposal.clientId,
      });

      const pending: { count: string }[] = await manager.query(
        `SELECT count(*) AS count FROM contract_signatories
          WHERE proposal_id = $1 AND signed_at IS NULL
            AND version_n = (SELECT n FROM contract_versions WHERE proposal_id = $1 AND current)`,
        [id],
      );
      if (Number(pending[0]?.count ?? '1') === 0) {
        contract.signedAt = this.clock.now();
        await manager.save(contract);
        await this.audit.record(manager, {
          type: 'contract.signed',
          summary: 'Contract signed by everyone',
          entity: 'contract',
          entityId: id,
          clientId: proposal.clientId,
        });
        await this.contracting.release(manager, proposal, 1);
        await this.contracting.notify(manager, proposal, 'signed');
      }
      return this.view.build(manager, proposal);
    });
  }

  private requireSigning(contract: ContractEntity): void {
    if (contract.sentAt === null) {
      throw new DomainError('conflict', { rule: 'RN-CTR-01' });
    }
    if (contract.signedAt !== null) {
      throw new DomainError('conflict', { rule: 'RN-CTR-07' });
    }
  }

  /**
   * Past the signature deadline nobody on the client side signs or asks for a
   * change; Limeira sends the contract again with a new deadline (spec RN-CTR-04).
   */
  private requireWithinDeadline(contract: ContractEntity): void {
    if (
      contract.signatureDueOn !== null &&
      this.clock.today() > contract.signatureDueOn
    ) {
      throw new DomainError('conflict', { rule: 'RN-CTR-04' });
    }
  }

  /**
   * Writes version `n` with the signatories of today: the sender, who signs by
   * sending, and every active client master (spec RN-CTR-03).
   */
  private async publishVersion(
    manager: EntityManager,
    proposal: ProposalEntity,
    contract: ContractEntity,
    actor: Actor,
    n: number,
    reason: string | null,
    fileId: string | undefined,
  ): Promise<void> {
    await manager.query(
      `INSERT INTO contract_versions (proposal_id, n, sent_at, sent_by, reason, file_id)
       VALUES ($1, $2, $6, $3, $4, $5)`,
      [proposal.id, n, actor.id, reason, fileId ?? null, this.clock.now()],
    );
    if (fileId !== undefined) {
      await this.files.attach(manager, actor, fileId, {
        purpose: 'contract',
        proposalId: proposal.id,
        linkType: 'contract_version',
        linkId: `${proposal.id}/${n}`,
      });
    }
    await manager.query(
      `INSERT INTO contract_signatories (proposal_id, version_n, user_id, name, email, side, signed_at)
       SELECT $1, $2, u.id, u.name, u.email, u.side,
              CASE WHEN u.id = $3 THEN $5::timestamptz END
         FROM users u
        WHERE u.id = $3 OR (u.client_id = $4 AND u.role = 'master' AND u.active)`,
      [proposal.id, n, actor.id, proposal.clientId, this.clock.now()],
    );
    contract.sentAt = this.clock.now();
    contract.signatureDueOn = addBusinessDays(
      this.clock.today(),
      RULES.signatureBusinessDays,
    );
    await manager.save(contract);
  }
}
