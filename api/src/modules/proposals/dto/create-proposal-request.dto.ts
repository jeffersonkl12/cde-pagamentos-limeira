import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsUUID,
} from 'class-validator';
import type { JsonValue } from '@common';
import { DISCIPLINES, RULES } from '@domain';
import type { Discipline } from '@domain';

export class CreateProposalRequestDto {
  /** Disciplines the client wants: `ARQ`, `EST`, `HID`, `ELE`. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(DISCIPLINES.length)
  @ArrayUnique()
  @IsIn(DISCIPLINES, { each: true })
  disciplines!: Discipline[];

  /** The questionnaire answers, kept as sent. Never changes afterwards. */
  @IsObject()
  answers!: { [key: string]: JsonValue };

  /** Files sent before, with the purpose `request_attachment`, by the same person. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(RULES.requestAttachmentLimit)
  @IsUUID('all', { each: true })
  fileIds?: string[];
}
