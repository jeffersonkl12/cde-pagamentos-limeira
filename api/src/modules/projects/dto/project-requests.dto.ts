import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

const TEXT_MAX_LENGTH = 2000;

export class CoordinationDto {
  @IsUUID()
  userId!: string;
}

export class ResponsibleDto {
  /** A Limeira master or staff person, or a designer. */
  @IsUUID()
  authorId!: string;
}

export class AssignmentDto {
  @IsIn(['coord', 'ver'])
  role!: 'coord' | 'ver';
}

export class CancelProjectDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  reason!: string;
}

export class LogQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(30)
  kind?: string;
}
