import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NOTE_KINDS } from '@domain';
import type { NoteKind } from '@domain';

const TITLE_MAX_LENGTH = 200;
const TEXT_MAX_LENGTH = 4000;

export class CreateNoteDto {
  @IsIn(NOTE_KINDS)
  kind!: NoteKind;

  @IsString()
  @MinLength(1)
  @MaxLength(TITLE_MAX_LENGTH)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  body!: string;

  @IsIn(['conceptual', 'basic', 'executive'])
  phase!: 'conceptual' | 'basic' | 'executive';

  /** The sheet the note is about; required in the executive stage and only there. */
  @IsOptional()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._ -]{0,59}$/)
  sheetCode?: string;

  /**
   * Only for Limeira: `answered` hands the note to the client (a question),
   * `open` keeps it on Limeira's side. Defaults to `answered` (spec RN-NOT-02).
   */
  @IsOptional()
  @IsIn(['open', 'answered'])
  status?: 'open' | 'answered';
}

export class ReplyNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  text!: string;
}
