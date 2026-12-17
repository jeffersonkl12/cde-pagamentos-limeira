import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PLANS, RULES } from '@domain';
import type { Plan } from '@domain';

const TEXT_MAX_LENGTH = 2000;

export class ApproveProposalDto {
  /** The plan the client chooses; the value is computed by the server (spec RN-PRO-10). */
  @IsIn(PLANS)
  plan!: Plan;

  @IsOptional()
  @IsString()
  @MaxLength(TEXT_MAX_LENGTH)
  notes?: string;
}

export class RequestAdjustmentsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  reason!: string;
}

export class RenewProposalDto {
  @IsIn(RULES.renewalValidityDays)
  days!: number;

  @IsOptional()
  @IsString()
  @MaxLength(TEXT_MAX_LENGTH)
  message?: string;
}

export class DoNotPesterDto {
  @IsBoolean()
  active!: boolean;
}
