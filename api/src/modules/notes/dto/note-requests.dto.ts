import { registerDecorator } from 'class-validator';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NOTE_KINDS, isNoteView } from '@domain';
import type { NoteKind, NoteView } from '@domain';

const TITLE_MAX_LENGTH = 200;
const TEXT_MAX_LENGTH = 4000;

/** The technical content of a note must be well formed and bounded (spec RN-NOT-09, SEG-08). */
function IsNoteViewValue(): PropertyDecorator {
  return (target, propertyKey) => {
    if (typeof propertyKey !== 'string') {
      return;
    }
    registerDecorator({
      name: 'isNoteView',
      target: target.constructor,
      propertyName: propertyKey,
      validator: {
        validate: (value: unknown): boolean => isNoteView(value),
        defaultMessage: (): string =>
          'view must hold only camera, guids, layers, section and anchor, well formed',
      },
    });
  };
}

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

  /** Camera, selected elements, layers, section plane and PDF anchor the viewer saved with the note (spec RN-NOT-09). */
  @IsOptional()
  @IsNoteViewValue()
  view?: NoteView;
}

export class ReplyNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TEXT_MAX_LENGTH)
  text!: string;
}
