import { PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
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

/** One IFC file of a model revision, tagged with the discipline it belongs to. */
export class IfcFileDto {
  @IsIn(DISCIPLINES)
  discipline!: Discipline;

  /** Uploaded before with the purpose `model`. */
  @IsUUID()
  fileId!: string;
}

/** Shares a new revision P of the model; `items` describes what it brings (spec RN-APR-02). */
export class CreateRevisionDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ITEMS)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  items?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => IfcFileDto)
  ifc?: IfcFileDto[];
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

  /** The PDF of the sheet, uploaded before with the purpose `sheet`; its name follows RN-DOC-05. */
  @IsOptional()
  @IsUUID()
  fileId?: string;
}

/** A set of sheets of one discipline, sent for analysis as S3 (spec RN-APR-07). */
export class CreateSheetSetDto {
  @IsIn(DISCIPLINES)
  discipline!: Discipline;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => SheetDto)
  sheets!: SheetDto[];
}

/** The stamped PDF that stands for one approved sheet when it is released for the works. */
export class StampedSheetDto extends PickType(SheetDto, ['code'] as const) {
  /** Uploaded before with the purpose `sheet`; its name carries the revision `C0n` (RN-DOC-05). */
  @IsUUID()
  fileId!: string;
}

/** The mandatory declaration that only the stamp changes between S3 and A2. */
export class PublishA2Dto {
  @Equals(true)
  onlyStampChanged!: boolean;

  /** Exactly the sheets of the approved set. Required when that set has files. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => StampedSheetDto)
  sheets?: StampedSheetDto[];
}

/** The thumbnail of a revision: an image uploaded before with the purpose `thumbnail`. */
export class SetThumbnailDto {
  @IsUUID()
  fileId!: string;
}
