export class PendingItem {
  /** What is pending, as a stable name: `approval`, `note`, `payment`, `receipt_review`... */
  kind!: string;
  phase!: string | null;
  /** Code or number the person recognizes: a note code, `3` for installment 3, a document code. */
  reference!: string | null;
  /** The deadline, when the rule gives one (an approval's effective deadline, a review's due date). */
  dueOn!: string | null;
}

export class PendingsResponse {
  /** What waits for the client: approvals, notes in their turn, returned files, payments. */
  client!: PendingItem[];
  /** What waits for Limeira: revisions and sheets, note replies, reviews, receipts, replanning. */
  limeira!: PendingItem[];
}
