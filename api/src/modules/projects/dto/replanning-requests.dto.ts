import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { STAGE_PHASES } from '@domain';
import type { StagePhase } from '@domain';

const TEXT_MAX_LENGTH = 2000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ReplanningStageDto {
  @IsIn(STAGE_PHASES)
  phase!: StagePhase;

  @Matches(DATE)
  startOn!: string;

  @Matches(DATE)
  endOn!: string;
}

/** The new dates of the stages that are not concluded yet (spec RN-PRJ-03). */
export class ProposeReplanningDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  reason!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(STAGE_PHASES.length)
  @ValidateNested({ each: true })
  @Type(() => ReplanningStageDto)
  stages!: ReplanningStageDto[];
}

export class DecideReplanningDto {
  @IsIn(['approve', 'refuse'])
  decision!: 'approve' | 'refuse';

  @IsOptional()
  @IsString()
  @MaxLength(TEXT_MAX_LENGTH)
  answer?: string;
}
