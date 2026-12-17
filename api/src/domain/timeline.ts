import { addBusinessDays, addDays, calendarDaysBetween } from './business-days';
import type { BusinessDate } from './business-date';
import type { StagePhase } from './schedule';

export interface StageFacts {
  readonly phase: StagePhase;
  readonly startOn: BusinessDate;
  readonly endOn: BusinessDate;
  readonly realStartOn: BusinessDate | null;
  readonly realEndOn: BusinessDate | null;
}

export interface TimelineInput {
  readonly stages: readonly StageFacts[];
  readonly today: BusinessDate;
  /** Business days Limeira made the client wait, per stage in progress (spec 18.3.3). */
  readonly limeiraWaitBusinessDays: Partial<Record<StagePhase, number>>;
  /** The executive stage cannot start until installment 2 is paid (spec RN-FIN-05). */
  readonly executiveGated: boolean;
}

export type StageState = 'done' | 'current' | 'future';

export interface TimelineRow {
  readonly phase: StagePhase;
  readonly state: StageState;
  readonly plannedStartOn: BusinessDate;
  readonly plannedEndOn: BusinessDate;
  readonly forecastStartOn: BusinessDate;
  readonly forecastEndOn: BusinessDate;
  /** Calendar days late (negative: early). Only Limeira's delay; the client's wait is counted apart. */
  readonly delayDays: number;
  readonly gated: boolean;
}

/**
 * Planned × actual × forecast (spec RN-PRZ-03, 18.3.4). A finished stage is
 * late by `realEnd − end`; the stage in progress is forecast to end at its
 * real start + duration + the time Limeira made the client wait, never
 * before today; later stages move by the delay accumulated so far (never
 * earlier than planned); a stage held by payment starts no earlier than today.
 */
export function buildTimeline(input: TimelineInput): TimelineRow[] {
  const rows: TimelineRow[] = [];
  let carried = 0;
  let currentFound = false;
  for (const stage of input.stages) {
    const duration = calendarDaysBetween(stage.startOn, stage.endOn);
    const gated =
      stage.phase === 'executive' &&
      input.executiveGated &&
      stage.realEndOn === null;
    if (stage.realEndOn !== null) {
      const delay = calendarDaysBetween(stage.endOn, stage.realEndOn);
      rows.push({
        phase: stage.phase,
        state: 'done',
        plannedStartOn: stage.startOn,
        plannedEndOn: stage.endOn,
        forecastStartOn: stage.realStartOn ?? stage.startOn,
        forecastEndOn: stage.realEndOn,
        delayDays: delay,
        gated: false,
      });
      carried = Math.max(0, delay);
      continue;
    }
    const inProgress = !currentFound && stage.realStartOn !== null;
    currentFound = true;
    if (inProgress && stage.realStartOn !== null) {
      const wait = input.limeiraWaitBusinessDays[stage.phase] ?? 0;
      const projected = addBusinessDays(
        addDays(stage.realStartOn, duration),
        wait,
      );
      const forecastEnd = projected > input.today ? projected : input.today;
      const delay = calendarDaysBetween(stage.endOn, forecastEnd);
      rows.push({
        phase: stage.phase,
        state: 'current',
        plannedStartOn: stage.startOn,
        plannedEndOn: stage.endOn,
        forecastStartOn: stage.realStartOn,
        forecastEndOn: forecastEnd,
        delayDays: delay,
        gated,
      });
      carried = Math.max(0, delay);
      continue;
    }
    let forecastStart = addDays(stage.startOn, carried);
    if (gated && forecastStart < input.today) {
      forecastStart = input.today;
    }
    const shift = calendarDaysBetween(stage.startOn, forecastStart);
    rows.push({
      phase: stage.phase,
      state: 'future',
      plannedStartOn: stage.startOn,
      plannedEndOn: stage.endOn,
      forecastStartOn: forecastStart,
      forecastEndOn: addDays(stage.endOn, shift),
      delayDays: shift,
      gated,
    });
    carried = shift;
  }
  return rows;
}
