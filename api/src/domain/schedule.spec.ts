import { addDays, isBusinessDay } from './business-days';
import {
  buildSchedule,
  installmentReleasedBy,
  previousPhase,
  STAGE_PHASES,
} from './schedule';

/** Independent re-statement of the prototype's `etapasDe`, written the way the spec's pseudo-code reads. */
function reference(
  start: string,
  weeks: number,
): { ini: string; fim: string }[] {
  const weights = [4, 6, 6, 8, 2];
  const total = 26;
  let cursor = start;
  return weights.map((weight) => {
    const w = Math.max(1, Math.floor((weeks * weight) / total + 0.5));
    const item = { ini: cursor, fim: addDays(cursor, w * 7 - 3) };
    cursor = addDays(cursor, w * 7);
    return item;
  });
}

describe('initial schedule (spec 18.2)', () => {
  // 2027-01-04 is a Monday.
  it('gives the default 26 weeks as 4, 6, 6, 8 and 2 weeks, each ending on a Friday', () => {
    const stages = buildSchedule('2027-01-04', 26);

    expect(stages.map((stage) => stage.phase)).toEqual([...STAGE_PHASES]);
    expect(stages.map((stage) => [stage.startOn, stage.endOn])).toEqual([
      ['2027-01-04', '2027-01-29'],
      ['2027-02-01', '2027-03-12'],
      ['2027-03-15', '2027-04-23'],
      ['2027-04-26', '2027-06-18'],
      ['2027-06-21', '2027-07-02'],
    ]);
    expect(stages.every((stage) => isBusinessDay(stage.endOn))).toBe(true);
  });

  it('matches the prototype for every duration from 4 to 60 weeks', () => {
    for (let weeks = 4; weeks <= 60; weeks += 1) {
      const expected = reference('2027-01-04', weeks);

      const actual = buildSchedule('2027-01-04', weeks).map((stage) => ({
        ini: stage.startOn,
        fim: stage.endOn,
      }));

      expect(actual).toEqual(expected);
    }
  });

  it('keeps every stage at least one week long and the stages contiguous', () => {
    for (let weeks = 1; weeks <= 104; weeks += 1) {
      const stages = buildSchedule('2027-01-04', weeks);
      stages.forEach((stage, index) => {
        expect(stage.endOn >= stage.startOn).toBe(true);
        const next = stages[index + 1];
        if (next !== undefined) {
          expect(
            (Date.parse(next.startOn) - Date.parse(stage.startOn)) %
              604_800_000,
          ).toBe(0);
          expect(next.startOn > stage.endOn).toBe(true);
        }
      });
    }
  });

  it('does not move a start that is not a Monday: the end is then not a Friday (prototype behaviour, D-03)', () => {
    const stages = buildSchedule('2027-01-06', 26);

    expect(stages[0]?.endOn).toBe('2027-01-31');
    expect(isBusinessDay('2027-01-31')).toBe(false);
  });
});

describe('phase order and installments', () => {
  it('orders the approval phases and names the installment each one releases (RN-APR-01, RN-FIN-02)', () => {
    expect(previousPhase('preliminary')).toBeNull();
    expect(previousPhase('conceptual')).toBe('preliminary');
    expect(previousPhase('executive')).toBe('basic');
    expect(installmentReleasedBy('preliminary')).toBeNull();
    expect(installmentReleasedBy('conceptual')).toBeNull();
    expect(installmentReleasedBy('basic')).toBe(2);
    expect(installmentReleasedBy('executive')).toBe(3);
  });
});
