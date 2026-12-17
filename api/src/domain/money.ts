const HUNDREDTHS = 100;

/**
 * Areas are stored in hundredths of a square metre so every calculation is
 * integer arithmetic (spec ADR-09). Callers have already validated that the
 * input has at most two decimals.
 */
export function areaToHundredths(areaM2: number): number {
  return Math.round(areaM2 * HUNDREDTHS);
}

export function hundredthsToArea(hundredths: number): number {
  return hundredths / HUNDREDTHS;
}

/**
 * Contract value in cents: area × price per m², computed by the server only
 * (spec RN-PRO-10). Rounds half up to the cent.
 */
export function contractValueCents(
  areaHundredths: number,
  pricePerM2Cents: number,
): number {
  return Math.floor(
    (areaHundredths * pricePerM2Cents + HUNDREDTHS / 2) / HUNDREDTHS,
  );
}

/**
 * Splits the contract value into installments by percentage with integer
 * arithmetic; the last one absorbs the remainder so the sum is exact
 * (spec RN-FIN-08). Percentages must add up to 100.
 */
export function splitInstallments(
  totalCents: number,
  percentages: readonly number[],
): number[] {
  const parts = percentages.map((percentage) =>
    Math.floor((totalCents * percentage + HUNDREDTHS / 2) / HUNDREDTHS),
  );
  const allButLast = parts.slice(0, -1).reduce((sum, part) => sum + part, 0);
  return [...parts.slice(0, -1), totalCents - allButLast];
}
