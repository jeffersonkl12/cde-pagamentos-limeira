import { isBusinessDate, toBusinessDate } from './business-date';
import { Clock } from './clock';

class FixedClock extends Clock {
  constructor(private readonly instant: Date) {
    super();
  }

  now(): Date {
    return this.instant;
  }
}

describe('toBusinessDate', () => {
  it('uses the São Paulo calendar day, not the UTC one (ADR-07)', () => {
    // 02:30 UTC is still the previous evening in São Paulo (UTC-3).
    expect(toBusinessDate(new Date('2026-03-10T02:30:00Z'))).toBe('2026-03-09');
    expect(toBusinessDate(new Date('2026-03-10T03:00:00Z'))).toBe('2026-03-10');
  });

  it('is independent of the process time zone', () => {
    expect(toBusinessDate(new Date('2026-07-01T12:00:00Z'), 'Asia/Tokyo')).toBe(
      '2026-07-01',
    );
    expect(toBusinessDate(new Date('2026-07-01T16:00:00Z'), 'Asia/Tokyo')).toBe(
      '2026-07-02',
    );
  });
});

describe('isBusinessDate', () => {
  it('accepts real calendar days only', () => {
    expect(isBusinessDate('2026-02-28')).toBe(true);
    expect(isBusinessDate('2028-02-29')).toBe(true);
    expect(isBusinessDate('2026-02-29')).toBe(false);
    expect(isBusinessDate('2026-13-01')).toBe(false);
    expect(isBusinessDate('26-01-01')).toBe(false);
    expect(isBusinessDate('2026-01-01T00:00:00Z')).toBe(false);
  });
});

describe('Clock', () => {
  it('derives today from the injected instant', () => {
    const clock = new FixedClock(new Date('2026-03-10T02:30:00Z'));

    expect(clock.today()).toBe('2026-03-09');
  });
});
