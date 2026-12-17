import { FileResponse } from '@files';

export class DocumentAuthorResponse {
  name!: string;
  registration!: string | null;
}

export class DocumentResponse {
  id!: string;
  code!: string;
  name!: string;
  group!: string;
  category!: string | null;
  rev!: number;
  /** Who sends it: `limeira` or `client`. */
  side!: string;
  /** Limeira has not delivered it yet. */
  pending!: boolean;
  deliveredOn!: string | null;
  author!: DocumentAuthorResponse | null;
  /** `none` for Limeira documents; the client's go through `pending`, `approved` or `returned`. */
  review!: string;
  reviewDueOn!: string | null;
  returnReason!: string | null;
  files!: FileResponse[];
  createdAt!: string;
}

export class DownloadConfirmationResponse {
  confirmed!: boolean;
  /** True when this confirmation was the last final file and the project was archived (spec RN-ARQ-02). */
  archived!: boolean;
}
