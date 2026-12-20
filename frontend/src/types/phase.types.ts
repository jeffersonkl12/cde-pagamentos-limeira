import type { Discipline, Phase, PhaseStatus } from '@constants/phase.constants'

export type RevisionState = 'shared' | 'published'

/** A picture or file the client checks before approving (a facade, a floor layout, the quantities sheet). */
export interface RevisionItem {
  code: string
  name: string
  kind: 'facade' | 'layout' | 'model' | 'quantities' | 'document'
  /** Label drawn on the demo illustration (N, S, L, O or the floor). */
  art: string
  viewed: boolean
}

export interface RevisionFile {
  discipline: Discipline
  name: string
  sizeMb: number
}

/** `RevisionResponse`: one version of the model of a phase (P = shared for approval, C = published). */
export interface Revision {
  code: string
  state: RevisionState
  sharedOn: string
  forApproval: boolean
  originCode: string | null
  /** True once the client approved it or a newer one replaced it. */
  archived: boolean
  items: RevisionItem[]
  files: RevisionFile[]
}

export interface Sheet {
  code: string
  title: string
  discipline: Discipline
}

export type SheetSetState = 'S3' | 'A2'

export interface SheetSet {
  discipline: Discipline
  rev: string
  state: SheetSetState
  issuedOn: string
  responsibleName: string
  sheets: Sheet[]
  viewed: boolean
}

export interface ChecklistItem {
  id: string
  label: string
  detail: string
  done: boolean
  target: 'facades' | 'layouts' | 'sheets' | 'notes' | 'deliverables'
}

export interface PhaseAdjustments {
  notes: string
  requestedAt: string
  requestedBy: string
}

export interface PhaseDetail {
  phase: Phase
  status: PhaseStatus
  approvedAt: string | null
  approvedBy: string | null
  approvalDueOn: string | null
  adjustments: PhaseAdjustments | null
  blockingNoteIds: string[]
  revisions: Revision[]
  sets: SheetSet[]
  /** Why the phase has not started yet (previous phase pending, installment unpaid). */
  lockedReason: string | null
  /** "Before approving" steps, in plain words. */
  checklist: ChecklistItem[]
  canApprove: boolean
  cannotApproveReason: string | null
  /** The final files of the delivery phase. */
  finalFiles: { name: string; sizeMb: number }[]
}

export interface ApprovalInput {
  notes: string
}

export interface RevisionUploadInput {
  phase: Phase
  fileNames: string[]
}
