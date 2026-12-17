import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Min,
} from 'class-validator';
import { SafeText } from '@common';
import { DOCUMENT_CATEGORIES } from '@domain';
import type { DocumentCategory } from '@domain';

const MAX_FILES = 20;
const TEXT_MAX_LENGTH = 2000;

export const DOCUMENT_GROUPS = ['preliminary', 'complementary'] as const;
export type DocumentGroup = (typeof DOCUMENT_GROUPS)[number];

/**
 * Creates a document. Limeira picks the group (and the category of a
 * complementary one) and may leave the files out, which makes the document
 * "pending". The client coordinator only sends files for the preliminary
 * study, always with at least one file (spec RN-APR-08, RN-APR-09).
 */
export class CreateDocumentDto {
  @SafeText(200)
  name!: string;

  @IsOptional()
  @IsIn(DOCUMENT_GROUPS)
  group?: DocumentGroup;

  @IsOptional()
  @IsIn(DOCUMENT_CATEGORIES)
  category?: DocumentCategory;

  /** Limeira's own code (spec RN-DOC-05); generated when absent. */
  @IsOptional()
  @Matches(/^[A-Z0-9-]{10,40}$/)
  code?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_FILES)
  @IsUUID('all', { each: true })
  fileIds?: string[];
}

/** Files of a delivery or of a new revision of an existing document. */
export class DocumentFilesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_FILES)
  @IsUUID('all', { each: true })
  fileIds!: string[];
}

export class ConferDocumentDto {
  @IsBoolean()
  approved!: boolean;

  @IsOptional()
  @SafeText(TEXT_MAX_LENGTH)
  reason?: string;
}

/** The browser says a file arrived whole: its size and SHA-256 must be those the server stored (spec RN-DOC-03). */
export class ConfirmDownloadDto {
  @IsUUID()
  fileId!: string;

  @IsInt()
  @Min(0)
  size!: number;

  @Matches(/^[0-9a-f]{64}$/)
  sha256!: string;
}
