import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { SafeText } from '@common';
import type { JsonValue } from '@common';
import { PLANS } from '@domain';
import type { Plan } from '@domain';
import { PricePerM2Dto } from './price-per-m2.dto';

export const BUSINESS_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AREA_M2 = 1_000_000;
const MAX_VALIDITY_DAYS = 365;
const MESSAGE_MAX_LENGTH = 2000;

export class CreateProposalDto {
  @IsString()
  @MaxLength(20)
  clientId!: string;

  /** The request this proposal answers; optional (spec RN-PRO-03). */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  requestId?: string;

  @SafeText(200)
  worksite!: string;

  @SafeText(200)
  location!: string;

  /** Square metres, at most two decimals. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_AREA_M2)
  areaM2!: number;

  /** Defaults to today. */
  @IsOptional()
  @Matches(BUSINESS_DATE_PATTERN)
  issuedOn?: string;

  /** Calendar days; default 15. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_VALIDITY_DAYS)
  validityDays?: number;

  /** Defaults to the plan suggested by the request's disciplines. */
  @IsOptional()
  @IsIn(PLANS)
  defaultPlan?: Plan;

  @ValidateNested()
  @Type(() => PricePerM2Dto)
  pricePerM2Cents!: PricePerM2Dto;

  @IsOptional()
  @IsObject()
  content?: { [key: string]: JsonValue };

  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_MAX_LENGTH)
  message?: string;
}
