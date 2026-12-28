/**
 * Every deadline and constant of the business rules, in one place (spec 18.1,
 * RN-PRZ-06). Business-day values count Monday to Friday. The front end reads
 * these from `GET /config` instead of keeping its own copy (spec G-10, G-11).
 */
export const RULES = {
  /** Limeira answers a proposal request. */
  requestResponseBusinessDays: 2,
  /** Limeira revises a proposal after the client asked for adjustments. */
  proposalRevisionBusinessDays: 2,
  /** Limeira sends the contract after the approval. */
  contractSendBusinessDays: 1,
  /** The client signs the contract. */
  signatureBusinessDays: 3,
  /** The client pays an installment after it is billed. */
  paymentBusinessDays: 3,
  /** Limeira starts the project after the first installment is paid. */
  projectStartBusinessDays: 2,
  /** Limeira confirms a payment receipt. */
  receiptConfirmationBusinessDays: 1,
  /** Answer to a note in the model stages, and in the executive stage. */
  noteResponseBusinessDays: 2,
  noteResponseExecutiveBusinessDays: 5,
  /** The client approves a shared revision within this time (plus the time Limeira made it wait). */
  approvalBusinessDays: 5,
  /** Limeira publishes C or A2 after the approval. */
  publishBusinessDays: 2,
  /** The manager decides a replanning request. */
  replanningDecisionBusinessDays: 1,
  /** Limeira checks a document the client uploaded (approve or return it). */
  documentReviewBusinessDays: 2,
  /** A project is archived this many calendar days after the final delivery (spec RN-ARQ-04). */
  archiveAfterDays: 60,
  /** An upload that was never linked is collected after this many hours (spec RN-DOC-09). */
  pendingFileHours: 24,
  /** How many files a proposal request may carry. */
  requestAttachmentLimit: 10,
  /** Default length of a project and the allowed range, in weeks. */
  defaultProjectWeeks: 26,
  /** Default validity of a proposal, in calendar days. */
  defaultProposalValidityDays: 15,
  /** Validities a renewal may choose. */
  renewalValidityDays: [7, 15, 30],
  /** Percentage of each installment: signature, basic project approval, executive project approval. */
  installmentPercentages: [40, 30, 30],
} as const;

export type Rules = typeof RULES;
