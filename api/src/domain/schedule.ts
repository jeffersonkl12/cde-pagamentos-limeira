import { addDays } from './business-days';
import type { BusinessDate } from './business-date';

/** The five stages of a project, in order (spec 18.2). The last one has no approval cycle. */
export const STAGE_PHASES = [
  'preliminary',
  'conceptual',
  'basic',
  'executive',
  'delivery',
] as const;
export type StagePhase = (typeof STAGE_PHASES)[number];

/** The four stages the client approves (spec 6.3); `preliminary` is only published by Limeira. */
export const APPROVAL_PHASES = [
  'preliminary',
  'conceptual',
  'basic',
  'executive',
] as const;
export type ApprovalPhase = (typeof APPROVAL_PHASES)[number];

export const STAGE_WEIGHTS: Record<StagePhase, number> = {
  preliminary: 4,
  conceptual: 6,
  basic: 6,
  executive: 8,
  delivery: 2,
};

export const DEFAULT_PROJECT_WEEKS = 26;
const DAYS_PER_WEEK = 7;
/** A stage that starts on a Monday ends on the Friday of its last week. */
const FRIDAY_OFFSET = 3;

export interface PlannedStage {
  readonly phase: StagePhase;
  readonly startOn: BusinessDate;
  readonly endOn: BusinessDate;
}

/**
 * The initial schedule, reproducing the prototype's `etapasDe` (spec 18.2):
 * every stage gets `round(weeks × weight / total)` weeks, at least one, and
 * starts the week after the previous one. The sum of the weeks may differ from
 * `weeks` because of the rounding and the minimum: that is the prototype's behaviour.
 */
export function buildSchedule(
  startOn: BusinessDate,
  weeks: number,
): PlannedStage[] {
  const total = STAGE_PHASES.reduce(
    (sum, phase) => sum + STAGE_WEIGHTS[phase],
    0,
  );
  const stages: PlannedStage[] = [];
  let cursor = startOn;
  for (const phase of STAGE_PHASES) {
    // `Math.round` rounds .5 up for positive values, as the prototype does.
    const stageWeeks = Math.max(
      1,
      Math.round((weeks * STAGE_WEIGHTS[phase]) / total),
    );
    stages.push({
      phase,
      startOn: cursor,
      endOn: addDays(cursor, stageWeeks * DAYS_PER_WEEK - FRIDAY_OFFSET),
    });
    cursor = addDays(cursor, stageWeeks * DAYS_PER_WEEK);
  }
  return stages;
}

/** The phase that must be approved before this one becomes available (spec RN-APR-01). */
export function previousPhase(phase: ApprovalPhase): ApprovalPhase | null {
  const index = APPROVAL_PHASES.indexOf(phase);
  return index <= 0 ? null : (APPROVAL_PHASES[index - 1] ?? null);
}

/** The installment a phase's approval releases: basic → 2, executive → 3 (spec RN-FIN-02). */
export function installmentReleasedBy(phase: ApprovalPhase): number | null {
  if (phase === 'basic') {
    return 2;
  }
  return phase === 'executive' ? 3 : null;
}

export const MODEL_PHASES = ['conceptual', 'basic'] as const;
export type ModelPhase = (typeof MODEL_PHASES)[number];

export function isApprovalPhase(value: string): value is ApprovalPhase {
  return APPROVAL_PHASES.some((phase) => phase === value);
}

export function isModelPhase(value: string): value is ModelPhase {
  return MODEL_PHASES.some((phase) => phase === value);
}

/** The stage a phase's approval opens: the next one in the schedule (spec RN-PRJ-02). */
export function nextStage(phase: StagePhase): StagePhase | null {
  const index = STAGE_PHASES.indexOf(phase);
  return STAGE_PHASES[index + 1] ?? null;
}
