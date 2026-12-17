import {
  addBusinessDays,
  addDays,
  businessDaysBetween,
  isBusinessDay,
} from './business-days';

describe('business days (spec 18.3.1)', () => {
  // 2026-12-14 is a Monday.
  it('knows weekends', () => {
    expect(isBusinessDay('2026-12-14')).toBe(true);
    expect(isBusinessDay('2026-12-18')).toBe(true);
    expect(isBusinessDay('2026-12-19')).toBe(false);
    expect(isBusinessDay('2026-12-20')).toBe(false);
  });

  it('starts counting the day after: Friday + 1 is Monday', () => {
    expect(addBusinessDays('2026-12-18', 1)).toBe('2026-12-21');
    expect(addBusinessDays('2026-12-14', 3)).toBe('2026-12-17');
    expect(addBusinessDays('2026-12-17', 3)).toBe('2026-12-22');
  });

  it('counts from a weekend as if from the preceding Friday', () => {
    expect(addBusinessDays('2026-12-19', 1)).toBe('2026-12-21');
    expect(addBusinessDays('2026-12-20', 2)).toBe('2026-12-22');
  });

  it('returns the same day for zero', () => {
    expect(addBusinessDays('2026-12-19', 0)).toBe('2026-12-19');
  });

  it('crosses month and year ends and leap days', () => {
    expect(addBusinessDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('counts business days in (from, to]', () => {
    expect(businessDaysBetween('2026-12-14', '2026-12-18')).toBe(4);
    expect(businessDaysBetween('2026-12-18', '2026-12-21')).toBe(1);
    expect(businessDaysBetween('2026-12-19', '2026-12-20')).toBe(0);
    expect(businessDaysBetween('2026-12-18', '2026-12-18')).toBe(0);
    expect(businessDaysBetween('2026-12-18', '2026-12-14')).toBe(0);
  });

  it('is consistent: n business days later is exactly n business days between', () => {
    for (let start = 0; start < 21; start += 1) {
      const from = addDays('2026-12-01', start);
      for (let count = 0; count <= 12; count += 1) {
        expect(businessDaysBetween(from, addBusinessDays(from, count))).toBe(
          count,
        );
      }
    }
  });
});
