import { addDays } from './business-days';
import type { BusinessDate } from './business-date';

export const PLANS = ['Lite', 'Full', 'Ultra'] as const;
export type Plan = (typeof PLANS)[number];

export const DISCIPLINES = ['ARQ', 'EST', 'HID', 'ELE'] as const;
export type Discipline = (typeof DISCIPLINES)[number];

export type ProposalStatus = 'open' | 'revision' | 'approved';
/** `expired` is never stored: it is derived on read (spec RN-PRO-04). */
export type EffectiveProposalStatus = ProposalStatus | 'expired';

/** Disciplines each plan covers (spec 18.1). */
export const PLAN_DISCIPLINES: Record<Plan, readonly Discipline[]> = {
  Lite: ['ARQ', 'EST'],
  Full: ['ARQ', 'EST', 'HID', 'ELE'],
  Ultra: ['ARQ', 'EST', 'HID', 'ELE'],
};

/** Last day a proposal can still be approved: issue date plus the validity, in calendar days. */
export function proposalExpiresOn(
  issuedOn: BusinessDate,
  validityDays: number,
): BusinessDate {
  return addDays(issuedOn, validityDays);
}

/** `open` becomes `expired` the day after the last valid day (spec RN-PRO-04). */
export function effectiveProposalStatus(
  status: ProposalStatus,
  issuedOn: BusinessDate,
  validityDays: number,
  today: BusinessDate,
): EffectiveProposalStatus {
  return status === 'open' && today > proposalExpiresOn(issuedOn, validityDays)
    ? 'expired'
    : status;
}

/** `Lite` when the request only asks for architecture and structure; otherwise `Full` (spec RN-PRO-03). */
export function suggestedPlan(requested: readonly Discipline[]): Plan {
  const covered = PLAN_DISCIPLINES.Lite;
  return requested.every((discipline) => covered.includes(discipline))
    ? 'Lite'
    : 'Full';
}
