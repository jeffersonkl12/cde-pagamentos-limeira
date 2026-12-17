import type { JsonValue } from '@common';
import {
  EffectiveProposalStatus,
  Plan,
  contractValueCents,
  effectiveProposalStatus,
  hundredthsToArea,
  proposalExpiresOn,
} from '@domain';
import type {
  ContractingCancelled,
  DoNotPester,
  ProposalEntity,
} from '../entities/proposal.entity';

export class PricePerM2Response {
  lite!: number;
  full!: number;
  ultra!: number;
}

export class ProposalResponse {
  id!: string;
  clientId!: string;
  requestId!: string | null;
  worksite!: string;
  location!: string;
  areaM2!: number;
  issuedOn!: string;
  validityDays!: number;
  /** Last day the proposal can be approved. */
  expiresOn!: string;
  defaultPlan!: Plan;
  pricePerM2Cents!: PricePerM2Response;
  /** 0 is the original issue. */
  revision!: number;
  /** Stored status; `expired` is only in `effectiveStatus` (spec RN-PRO-04). */
  status!: string;
  effectiveStatus!: EffectiveProposalStatus;
  plan!: Plan | null;
  /** Contract value in cents, present once the plan is chosen. */
  valueCents!: number | null;
  approvedAt!: string | null;
  approvalNotes!: string | null;
  adjustments!: { reason: string; at: string } | null;
  newVersionDueOn!: string | null;
  doNotPester!: DoNotPester | null;
  contractingCancelled!: ContractingCancelled | null;
  projectId!: string | null;
  htmlFileId!: string | null;
  content!: { [key: string]: JsonValue };
  message!: string | null;
  createdAt!: string;
  version!: number;

  static from(proposal: ProposalEntity, today: string): ProposalResponse {
    const prices = new PricePerM2Response();
    prices.lite = proposal.pricePerM2Cents.Lite;
    prices.full = proposal.pricePerM2Cents.Full;
    prices.ultra = proposal.pricePerM2Cents.Ultra;

    const response = new ProposalResponse();
    response.id = proposal.id;
    response.clientId = proposal.clientId;
    response.requestId = proposal.requestId;
    response.worksite = proposal.worksite;
    response.location = proposal.location;
    response.areaM2 = hundredthsToArea(proposal.areaHundredths);
    response.issuedOn = proposal.issuedOn;
    response.validityDays = proposal.validityDays;
    response.expiresOn = proposalExpiresOn(
      proposal.issuedOn,
      proposal.validityDays,
    );
    response.defaultPlan = proposal.defaultPlan;
    response.pricePerM2Cents = prices;
    response.revision = proposal.revision;
    response.status = proposal.status;
    response.effectiveStatus = effectiveProposalStatus(
      proposal.status,
      proposal.issuedOn,
      proposal.validityDays,
      today,
    );
    response.plan = proposal.plan;
    response.valueCents =
      proposal.plan === null
        ? null
        : contractValueCents(
            proposal.areaHundredths,
            proposal.pricePerM2Cents[proposal.plan],
          );
    response.approvedAt = proposal.approvedAt?.toISOString() ?? null;
    response.approvalNotes = proposal.approvalNotes;
    response.adjustments =
      proposal.adjustmentsReason === null || proposal.adjustmentsAt === null
        ? null
        : {
            reason: proposal.adjustmentsReason,
            at: proposal.adjustmentsAt.toISOString(),
          };
    response.newVersionDueOn = proposal.newVersionDue;
    response.doNotPester = proposal.doNotPester;
    response.contractingCancelled = proposal.contractingCancelled;
    response.projectId = proposal.projectId;
    response.content = proposal.content;
    response.message = proposal.message;
    response.createdAt = proposal.createdAt.toISOString();
    response.version = proposal.version;
    response.htmlFileId = proposal.htmlFileId;
    return response;
  }
}
