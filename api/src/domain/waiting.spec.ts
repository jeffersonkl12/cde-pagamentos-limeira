import { addBusinessDays, addDays, countBusinessDays } from './business-days';
import {
  approvalDeadline,
  clip,
  deadlineWithPauses,
  mergeIntervals,
  waitedBusinessDays,
} from './waiting';

describe('waiting intervals (spec 18.3.3)', () => {
  it('clips an interval to the period and drops what falls outside', () => {
    expect(
      clip(
        { from: '2027-01-04', to: '2027-01-20' },
        '2027-01-10',
        '2027-01-15',
      ),
    ).toEqual({
      from: '2027-01-10',
      to: '2027-01-15',
    });
    expect(
      clip(
        { from: '2027-01-04', to: '2027-01-08' },
        '2027-01-10',
        '2027-01-15',
      ),
    ).toBeNull();
  });

  it('merges overlapping and touching intervals into their union, never their sum', () => {
    const merged = mergeIntervals([
      { from: '2027-01-12', to: '2027-01-15' },
      { from: '2027-01-04', to: '2027-01-08' },
      { from: '2027-01-06', to: '2027-01-11' },
      { from: '2027-01-11', to: '2027-01-12' },
    ]);

    expect(merged).toEqual([{ from: '2027-01-04', to: '2027-01-15' }]);
  });

  it('counts the business days of the union inside the period', () => {
    // Mon 4th to Mon 11th is five business days; the overlapping interval adds nothing.
    const intervals = [
      { from: '2027-01-04', to: '2027-01-11' },
      { from: '2027-01-06', to: '2027-01-09' },
    ];

    expect(waitedBusinessDays(intervals, '2027-01-01', '2027-02-01')).toBe(5);
    expect(waitedBusinessDays(intervals, '2027-01-05', '2027-01-07')).toBe(2);
    expect(waitedBusinessDays([], '2027-01-01', '2027-02-01')).toBe(0);
  });

  it('never counts more than the business days of the period (property)', () => {
    for (let a = 0; a < 14; a += 1) {
      for (let b = a; b < 20; b += 3) {
        const intervals = [
          { from: addDays('2027-01-04', a), to: addDays('2027-01-04', b) },
          { from: addDays('2027-01-06', a), to: addDays('2027-01-07', b + 2) },
        ];
        const waited = waitedBusinessDays(
          intervals,
          '2027-01-04',
          '2027-01-25',
        );
        expect(waited).toBeLessThanOrEqual(
          countBusinessDays('2027-01-04', '2027-01-25'),
        );
        expect(waited).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('gives the client the days Limeira made it wait on top of the 5 business days (RN-PRZ-02)', () => {
    expect(approvalDeadline('2027-01-04', 5, 0)).toBe('2027-01-11');
    expect(approvalDeadline('2027-01-04', 5, 2)).toBe('2027-01-13');
  });
});

describe('deadlines moved by pauses (RN-FIN-06)', () => {
  it('is the plain deadline without pauses', () => {
    expect(deadlineWithPauses('2027-01-04', 2, [])).toBe(
      addBusinessDays('2027-01-04', 2),
    );
  });

  it('moves later by the business days paused inside the counting', () => {
    // Monday 4th + 2 = Wednesday 6th; Tue 5th to Thu 7th paused (2 business days) gives Friday 8th.
    const pauses = [{ from: '2027-01-05', to: '2027-01-07' }];

    expect(deadlineWithPauses('2027-01-04', 2, pauses)).toBe('2027-01-08');
  });

  it('does not count the base day when a pause starts on it', () => {
    // Monday 4th + 2 counts Tue 5th and Wed 6th; a pause over Mon 4th and Tue 5th only costs Tuesday.
    const pauses = [{ from: '2027-01-04', to: '2027-01-06' }];

    expect(deadlineWithPauses('2027-01-04', 2, pauses)).toBe('2027-01-07');
  });

  it('follows a pause that begins after the first deadline once the deadline moves into it', () => {
    const pauses = [
      { from: '2027-01-05', to: '2027-01-06' },
      { from: '2027-01-07', to: '2027-01-08' },
    ];

    expect(deadlineWithPauses('2027-01-04', 2, pauses)).toBe('2027-01-08');
  });

  it('is never earlier than the plain deadline (property)', () => {
    for (let start = 0; start < 10; start += 1) {
      for (let count = 0; count < 6; count += 1) {
        const base = addDays('2027-01-04', start);
        const pauses = [{ from: addDays(base, 1), to: addDays(base, 4) }];
        expect(
          deadlineWithPauses(base, count, pauses) >=
            addBusinessDays(base, count),
        ).toBe(true);
      }
    }
  });
});
