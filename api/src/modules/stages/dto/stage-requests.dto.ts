import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SafeText } from '@common';
import { DISCIPLINES } from '@domain';
import type { Discipline } from '@domain';

const TEXT_MAX_LENGTH = 2000;
const MAX_ITEMS = 200;
const MAX_SHEETS = 500;

/** Shares a new revision P of the model; `items` describes what it brings (spec RN-APR-02). */
export class CreateRevisionDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ITEMS)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  items?: string[];
}

export class ApprovePhaseDto {
  @IsOptional()
  @IsString()
  @MaxLength(TEXT_MAX_LENGTH)
  notes?: string;
}

export class RequestAdjustmentsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  notes!: string;
}

export class SheetDto {
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._ -]{0,59}$/)
  code!: string;

  @SafeText(200)
  title!: string;
}

/** A set of sheets of one discipline, sent for analysis as S3 (spec RN-APR-07). */
export class CreateSheetSetDto {
  @IsIn(DISCIPLINES)
  discipline!: Discipline;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SHEETS)
  @ValidateNested({ each: true })
  @Type(() => SheetDto)
  sheets!: SheetDto[];
}

/** The mandatory declaration that only the stamp changes between S3 and A2. */
export class PublishA2Dto {
  @Equals(true)
  onlyStampChanged!: boolean;
}
