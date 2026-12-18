import type { Discipline } from '@domain';

export class RevisionFileResponse {
  discipline!: string | null;
  fileId!: string;
  /** Conversion of the IFC to `.frag`: `pending`, `running`, `done` or `failed`; the reader opens the IFC itself when it is not `done`. */
  conversion!: string | null;
}

export class RevisionThumbnailResponse {
  revisionCode!: string;
  fileId!: string;
}

export class RevisionResponse {
  code!: string;
  state!: string;
  sharedOn!: string;
  forApproval!: boolean;
  originCode!: string | null;
  items!: string[];
  files!: RevisionFileResponse[];
  /** Picture of the model drawn by the reader, or null while there is none. */
  thumbnailFileId!: string | null;
}

export class SheetResponse {
  code!: string;
  title!: string;
  fileId!: string | null;
}

export class SheetSetResponse {
  discipline!: Discipline;
  rev!: number;
  state!: string;
  issuedOn!: string;
  responsibleName!: string;
  declaration!: { by: string; at: string; origin: string } | null;
  sheets!: SheetResponse[];
}

export class PhaseDetailResponse {
  phase!: string;
  /** `unavailable`, `available`, `in_approval`, `adjustments_requested` or `approved`. */
  status!: string;
  approvedAt!: string | null;
  /** The client's approval deadline, before adding the time Limeira made it wait. */
  approvalBaseDueOn!: string | null;
  /** Deadline including the days the client waited for Limeira (spec RN-PRZ-02). */
  approvalDueOn!: string | null;
  adjustments!: { notes: string; at: string } | null;
  /** Notes that still block the approval. */
  blockingNotes!: number;
  revisions!: RevisionResponse[];
  sets!: SheetSetResponse[];
}
