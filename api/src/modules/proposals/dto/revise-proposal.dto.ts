import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SafeText } from '@common';
import type { JsonValue } from '@common';
import { PLANS } from '@domain';
import type { Plan } from '@domain';
import { PricePerM2Dto } from './price-per-m2.dto';

const MAX_AREA_M2 = 1_000_000;
const MAX_VALIDITY_DAYS = 365;
const TEXT_MAX_LENGTH = 2000;

/** A new version of the proposal (R01, R02…): what changed, plus any commercial field that changes (spec RN-PRO-06). */
export class ReviseProposalDto {
  /** What this version changes, shown in the revision history. */
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  changes!: string;

  /** A new HTML page for this version, uploaded before with the purpose `proposal_html`. */
  @IsOptional()
  @IsUUID()
  htmlFileId?: string;

  @IsOptional() @SafeText(200) worksite?: string;
  @IsOptional() @SafeText(200) location?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_AREA_M2)
  areaM2?: number;

  @IsOptional() @IsInt() @Min(1) @Max(MAX_VALIDITY_DAYS) validityDays?: number;
  @IsOptional() @IsIn(PLANS) defaultPlan?: Plan;

  @IsOptional()
  @ValidateNested()
  @Type(() => PricePerM2Dto)
  pricePerM2Cents?: PricePerM2Dto;

  @IsOptional() @IsObject() content?: { [key: string]: JsonValue };
  @IsOptional() @IsString() @MaxLength(TEXT_MAX_LENGTH) message?: string;
}
