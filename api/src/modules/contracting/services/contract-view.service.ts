import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { DomainError } from '@common';
import { Clock, contractingStage, contractingTurn } from '@domain';
import type { ContractingFacts } from '@domain';
import type { ProposalEntity } from '@proposals';
import {
  ChargeResponse,
  ContractResponse,
  InstallmentResponse,
  ReceiptResponse,
  SignatoryResponse,
} from '../dto/contract-response.dto';
import { ChargeEntity } from '../entities/charge.entity';
import { ContractEntity } from '../entities/contract.entity';
import { InstallmentEntity } from '../entities/installment.entity';
import { PaymentReceiptEntity } from '../entities/payment-receipt.entity';

interface SignatoryRow {
  id: string;
  name: string;
  email: string;
  side: string;
  signed_at: Date | null;
  valid: boolean;
}

/** Builds the read model of a contracting from its rows (spec 6.2: the stage is derived, never stored). */
@Injectable()
export class ContractViewService {
  constructor(private readonly clock: Clock) {}

  async build(
    manager: EntityManager,
    proposal: ProposalEntity,
  ): Promise<ContractResponse> {
    const contract = await manager
      .getRepository(ContractEntity)
      .findOneBy({ proposalId: proposal.id });
    if (contract === null) {
      throw new DomainError('not_found');
    }
    const installments = await manager
      .getRepository(InstallmentEntity)
      .find({ where: { proposalId: proposal.id }, order: { n: 'ASC' } });
    const charges = await manager
      .getRepository(ChargeEntity)
      .find({ where: { proposalId: proposal.id }, order: { issuedAt: 'ASC' } });
    const receipts = await manager.getRepository(PaymentReceiptEntity).find({
      where: { proposalId: proposal.id },
      order: { submittedAt: 'ASC' },
    });
    const versions: { n: number; file_id: string | null }[] =
      await manager.query(
        `SELECT n, file_id FROM contract_versions WHERE proposal_id = $1 AND current`,
        [proposal.id],
      );
    const currentVersion = versions[0]?.n ?? 0;
    const signatories: SignatoryRow[] = await manager.query(
      `SELECT s.id, s.name, s.email::text AS email, s.side, s.signed_at,
              (u.active AND (s.side = 'limeira' OR u.role = 'master')) AS valid
         FROM contract_signatories s
         JOIN users u ON u.id = s.user_id
        WHERE s.proposal_id = $1 AND s.version_n = $2
        ORDER BY s.side, s.name`,
      [proposal.id, currentVersion],
    );

    const firstCharge = charges.find(
      (charge) => charge.installmentN === 1 && charge.cancelledAt === null,
    );
    const facts: ContractingFacts = {
      cancelled: proposal.contractingCancelled !== null,
      projectStarted: proposal.projectId !== null,
      contractSent: contract.sentAt !== null,
      contractSigned: contract.signedAt !== null,
      firstInstallmentPaid: installments.some(
        (row) => row.n === 1 && row.paidAt !== null,
      ),
      changeRequested: contract.changeRequest !== null,
      signatoryInvalid: signatories.some(
        (row) => row.signed_at === null && !row.valid,
      ),
      signatureDueOn: contract.signatureDueOn,
      paymentDueOn: firstCharge?.dueOn ?? null,
      today: this.clock.today(),
    };
    const stage = contractingStage(facts);

    const response = new ContractResponse();
    response.proposalId = proposal.id;
    response.valueCents = contract.valueCents;
    response.stage = stage;
    response.turn = contractingTurn(stage, facts);
    response.sendDueOn = contract.sendDueOn;
    response.sentAt = contract.sentAt?.toISOString() ?? null;
    response.signatureDueOn = contract.signatureDueOn;
    response.signedAt = contract.signedAt?.toISOString() ?? null;
    response.changeRequest = contract.changeRequest;
    response.currentVersion = currentVersion;
    response.currentFileId = versions[0]?.file_id ?? null;
    response.mode = contract.mode;
    response.cancelled = proposal.contractingCancelled;
    response.signatories = signatories.map((row) => {
      const item = new SignatoryResponse();
      item.id = row.id;
      item.name = row.name;
      item.email = row.email;
      item.side = row.side;
      item.signedAt = row.signed_at?.toISOString() ?? null;
      item.valid = row.valid;
      return item;
    });
    response.installments = installments.map((row) => {
      const item = new InstallmentResponse();
      item.n = row.n;
      item.percentage = row.percentage;
      item.valueCents = row.valueCents;
      item.releasedAt = row.releasedAt?.toISOString() ?? null;
      item.paidAt = row.paidAt?.toISOString() ?? null;
      item.method = row.method;
      const charge = charges.find(
        (candidate) =>
          candidate.installmentN === row.n && candidate.cancelledAt === null,
      );
      item.charge = charge === undefined ? null : this.presentCharge(charge);
      item.receipts = receipts
        .filter((receipt) => receipt.installmentN === row.n)
        .map((receipt) => {
          const present = new ReceiptResponse();
          present.id = receipt.id;
          present.status = receipt.status;
          present.note = receipt.note;
          present.submittedAt = receipt.submittedAt.toISOString();
          present.decidedAt = receipt.decidedAt?.toISOString() ?? null;
          present.reason = receipt.reason;
          present.fileId = receipt.fileId;
          return present;
        });
      return item;
    });
    return response;
  }

  private presentCharge(charge: ChargeEntity): ChargeResponse {
    const response = new ChargeResponse();
    response.id = charge.id;
    response.valueCents = charge.valueCents;
    response.issuedAt = charge.issuedAt.toISOString();
    response.dueOn = charge.dueOn;
    response.cancelledAt = charge.cancelledAt?.toISOString() ?? null;
    return response;
  }
}
