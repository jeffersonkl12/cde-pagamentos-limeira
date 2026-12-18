import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';

/** Where the imported topics land (spec RN-NOT-03): the same stage, and the same sheet, for all of them. */
export class ImportBcfDto {
  /** Uploaded before with the purpose `bcf`. */
  @IsUUID()
  fileId!: string;

  @IsIn(['conceptual', 'basic', 'executive'])
  phase!: 'conceptual' | 'basic' | 'executive';

  @IsOptional()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._ -]{0,59}$/)
  sheetCode?: string;
}

export class ImportBcfResponse {
  imported!: number;
  /** Topics that had nothing to import (no title and no text). */
  skipped!: number;
  codes!: string[];
}
