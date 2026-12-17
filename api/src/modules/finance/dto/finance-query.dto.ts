import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PageQuery } from '@common';
import { INSTALLMENT_STATUSES } from '@domain';
import type { InstallmentStatus } from '@domain';

const BUSINESS_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class MilestonesQuery extends PageQuery {
  @IsOptional()
  @IsIn(INSTALLMENT_STATUSES)
  status?: InstallmentStatus;

  /** Limeira only: the client company to look at. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6)
  projectId?: string;
}

export class FinanceReportQuery {
  /** Limeira only: the client company to look at. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientId?: string;

  /** First day of the payments counted by month (inclusive). */
  @IsOptional()
  @Matches(BUSINESS_DATE)
  from?: string;

  /** Last day of the payments counted by month (inclusive). */
  @IsOptional()
  @Matches(BUSINESS_DATE)
  to?: string;
}
