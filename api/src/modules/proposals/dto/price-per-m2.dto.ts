import { IsInt, Max, Min } from 'class-validator';

const MAX_PRICE_CENTS = 10_000_000;

/** Price per square metre, in cents, for each plan (spec RN-PRO-03). */
export class PricePerM2Dto {
  @IsInt() @Min(1) @Max(MAX_PRICE_CENTS) lite!: number;
  @IsInt() @Min(1) @Max(MAX_PRICE_CENTS) full!: number;
  @IsInt() @Min(1) @Max(MAX_PRICE_CENTS) ultra!: number;
}
