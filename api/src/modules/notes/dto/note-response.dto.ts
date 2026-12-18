import type { NoteActions, NoteView } from '@domain';

export class NoteReplyResponse {
  ord!: number;
  authorId!: string;
  authorName!: string;
  at!: string;
  text!: string;
  side!: string;
}

export class NoteOriginResponse {
  author!: string;
  date!: string | null;
  file!: string;
}

export class NoteResponse {
  id!: string;
  code!: string;
  seq!: number;
  kind!: string;
  title!: string;
  body!: string;
  authorId!: string;
  authorName!: string;
  createdAt!: string;
  fromLimeira!: boolean;
  status!: string;
  /** Whose move it is: `limeira`, `client` or `none` (spec 6.4). */
  turn!: string;
  phase!: string;
  revisionCode!: string | null;
  sheetCode!: string | null;
  sheetTitle!: string | null;
  requestedAt!: string | null;
  addressedInRevision!: string | null;
  closedAt!: string | null;
  /** Camera, elements, layers, section plane and PDF anchor of the note (spec RN-NOT-09). */
  view!: NoteView | null;
  /** Set when the note came from a BCF file (spec RN-NOT-11). */
  origin!: NoteOriginResponse | null;
  /** When the side whose turn it is must answer; null when nobody owes an answer (spec RN-NOT-07). */
  deadline!: string | null;
  actions!: NoteActions;
  replies!: NoteReplyResponse[];
}
