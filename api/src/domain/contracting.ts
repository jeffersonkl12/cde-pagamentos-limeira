import type { BusinessDate } from './business-date';

export type ContractingStage =
  'contract' | 'signature' | 'payment' | 'start' | 'started' | 'cancelled';

/** Who has to act next (spec 6.2). */
export type Turn = 'client' | 'limeira';

export interface ContractingFacts {
  readonly cancelled: boolean;
  readonly projectStarted: boolean;
  readonly contractSent: boolean;
  readonly contractSigned: boolean;
  readonly firstInstallmentPaid: boolean;
  /** The client asked for a change and Limeira has not answered yet. */
  readonly changeRequested: boolean;
  /** A signatory is no longer an active master of the client (spec RN-CTR-06). */
  readonly signatoryInvalid: boolean;
  readonly signatureDueOn: BusinessDate | null;
  readonly paymentDueOn: BusinessDate | null;
  readonly today: BusinessDate;
}

/** The stage is derived from the facts and only moves forward through valid commands (spec RN-CTR-01). */
export function contractingStage(facts: ContractingFacts): ContractingStage {
  if (facts.cancelled) {
    return 'cancelled';
  }
  if (facts.projectStarted) {
    return 'started';
  }
  if (!facts.contractSent) {
    return 'contract';
  }
  if (!facts.contractSigned) {
    return 'signature';
  }
  return facts.firstInstallmentPaid ? 'start' : 'payment';
}

/** Whose move it is at the current stage; overdue client deadlines pass the turn to Limeira. */
export function contractingTurn(
  stage: ContractingStage,
  facts: ContractingFacts,
): Turn | null {
  switch (stage) {
    case 'contract':
    case 'start':
      return 'limeira';
    case 'signature': {
      const overdue =
        facts.signatureDueOn !== null && facts.today > facts.signatureDueOn;
      return overdue || facts.changeRequested || facts.signatoryInvalid
        ? 'limeira'
        : 'client';
    }
    case 'payment': {
      const overdue =
        facts.paymentDueOn !== null && facts.today > facts.paymentDueOn;
      return overdue ? 'limeira' : 'client';
    }
    case 'started':
    case 'cancelled':
      return null;
  }
}
