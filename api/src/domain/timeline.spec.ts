import { buildSchedule } from './schedule';
import { buildTimeline } from './timeline';
import type { StageFacts } from './timeline';

function stages(
  overrides: Partial<Record<number, Partial<StageFacts>>> = {},
): StageFacts[] {
  return buildSchedule('2027-01-04', 26).map((stage, index) => ({
    phase: stage.phase,
    startOn: stage.startOn,
    endOn: stage.endOn,
    realStartOn: null,
    realEndOn: null,
    ...overrides[index],
  }));
}

describe('timeline (RN-PRZ-03, 18.3.4)', () => {
  it('reports a finished stage as late by real end minus planned end, and early as negative', () => {
    const late = buildTimeline({
      stages: stages({
        0: { realStartOn: '2027-01-04', realEndOn: '2027-02-03' },
        1: { realStartOn: '2027-02-03' },
      }),
      today: '2027-02-04',
      limeiraWaitBusinessDays: {},
      executiveGated: false,
    });
    const early = buildTimeline({
      stages: stages({
        0: { realStartOn: '2027-01-04', realEndOn: '2027-01-27' },
        1: { realStartOn: '2027-01-27' },
      }),
      today: '2027-02-04',
      limeiraWaitBusinessDays: {},
      executiveGated: false,
    });

    expect(late[0]).toMatchObject({ state: 'done', delayDays: 5 });
    expect(early[0]).toMatchObject({ state: 'done', delayDays: -2 });
  });

  it("forecasts the stage in progress from its real start plus its length plus Limeira's wait, never before today", () => {
    const rows = buildTimeline({
      stages: stages({ 0: { realStartOn: '2027-01-04' } }),
      today: '2027-01-15',
      limeiraWaitBusinessDays: { preliminary: 2 },
      executiveGated: false,
    });

    // Planned end 2027-01-29 (25 days after the start) + 2 business days.
    expect(rows[0]).toMatchObject({
      state: 'current',
      forecastEndOn: '2027-02-02',
      delayDays: 4,
    });

    const overdue = buildTimeline({
      stages: stages({ 0: { realStartOn: '2027-01-04' } }),
      today: '2027-03-01',
      limeiraWaitBusinessDays: {},
      executiveGated: false,
    });
    expect(overdue[0]?.forecastEndOn).toBe('2027-03-01');
  });

  it('moves later stages by the delay accumulated so far, but never earlier than planned', () => {
    const delayed = buildTimeline({
      stages: stages({
        0: { realStartOn: '2027-01-04', realEndOn: '2027-02-03' },
        1: { realStartOn: '2027-02-03' },
      }),
      today: '2027-02-04',
      limeiraWaitBusinessDays: {},
      executiveGated: false,
    });
    const early = buildTimeline({
      stages: stages({
        0: { realStartOn: '2027-01-04', realEndOn: '2027-01-27' },
        1: { realStartOn: '2027-01-27' },
      }),
      today: '2027-01-28',
      limeiraWaitBusinessDays: {},
      executiveGated: false,
    });

    expect(delayed[2]?.state).toBe('future');
    // Stage 1 started 2 calendar days after its planned start, so it is forecast 2 days late.
    expect(delayed[2]?.delayDays).toBe(2);
    expect(early.slice(2).every((row) => row.delayDays >= 0)).toBe(true);
  });

  it('starts a stage held by payment no earlier than today (RN-FIN-05)', () => {
    const rows = buildTimeline({
      stages: stages({
        0: { realStartOn: '2027-01-04', realEndOn: '2027-01-29' },
        1: { realStartOn: '2027-02-01', realEndOn: '2027-03-12' },
        2: { realStartOn: '2027-03-15', realEndOn: '2027-04-23' },
      }),
      today: '2027-06-01',
      limeiraWaitBusinessDays: {},
      executiveGated: true,
    });

    expect(rows[3]).toMatchObject({
      phase: 'executive',
      gated: true,
      forecastStartOn: '2027-06-01',
    });
  });

  it('keeps the planned dates untouched in every row', () => {
    const planned = buildSchedule('2027-01-04', 26);

    const rows = buildTimeline({
      stages: stages(),
      today: '2027-05-01',
      limeiraWaitBusinessDays: {},
      executiveGated: false,
    });

    expect(rows.map((row) => [row.plannedStartOn, row.plannedEndOn])).toEqual(
      planned.map((stage) => [stage.startOn, stage.endOn]),
    );
  });
});
