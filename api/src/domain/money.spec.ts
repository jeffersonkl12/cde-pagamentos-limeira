import {
  areaToHundredths,
  contractValueCents,
  splitInstallments,
} from './money';

describe('money (spec ADR-09, RN-PRO-10, RN-FIN-08)', () => {
  it('turns an area into hundredths without float drift', () => {
    expect(areaToHundredths(120)).toBe(12000);
    expect(areaToHundredths(120.55)).toBe(12055);
    expect(areaToHundredths(0.29)).toBe(29);
    expect(areaToHundredths(1.005 * 100)).toBe(10050);
  });

  it('computes area × price per m² in cents, rounding half up', () => {
    expect(contractValueCents(12000, 8500)).toBe(1_020_000);
    expect(contractValueCents(12055, 8500)).toBe(1_024_675);
    // 0.01 m² × 50 cents = 0.5 cent -> rounds up to 1.
    expect(contractValueCents(1, 50)).toBe(1);
    expect(contractValueCents(1, 49)).toBe(0);
  });

  it('splits into 40/30/30 and the last installment absorbs the remainder', () => {
    expect(splitInstallments(1_000_000, [40, 30, 30])).toEqual([
      400_000, 300_000, 300_000,
    ]);
    expect(splitInstallments(1_000_001, [40, 30, 30])).toEqual([
      400_000, 300_000, 300_001,
    ]);
    expect(splitInstallments(1, [40, 30, 30])).toEqual([0, 0, 1]);
  });

  it('always adds up to the total, for any value', () => {
    for (let total = 0; total < 3000; total += 7) {
      const parts = splitInstallments(total, [40, 30, 30]);
      expect(parts.reduce((sum, part) => sum + part, 0)).toBe(total);
      expect(parts.every((part) => Number.isInteger(part) && part >= 0)).toBe(
        true,
      );
    }
  });
});
