import { IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

const MAX_WEEKS = 104;
const MIN_WEEKS = 4;

export class StartProjectDto {
  /** 3 to 6 digits, unique; defaults to the highest code plus one (spec RN-CTR-10). */
  @IsOptional()
  @Matches(/^[0-9]{3,6}$/)
  code?: string;

  /** Defaults to the next business day. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startOn?: string;

  /** Defaults to the proposal's `weeks` or 26. */
  @IsOptional()
  @IsInt()
  @Min(MIN_WEEKS)
  @Max(MAX_WEEKS)
  weeks?: number;

  /** An active Limeira master or staff person. */
  @IsUUID()
  coordLimeiraId!: string;

  /** An active master or staff person of the client. */
  @IsUUID()
  coordClientId!: string;
}
