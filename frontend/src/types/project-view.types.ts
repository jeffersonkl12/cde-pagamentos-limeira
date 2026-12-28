/** Shapes of the project screen, written by hand from the api DTOs. */
import type { Phase } from '@constants/phase.constants'
import type { ApiPendings, ApiProject, ApiSchedule } from '@typings/project-board.types'

export interface ApiPerson {
  id: string
  name: string
  email: string
  phone: string | null
}

export interface ApiProjectDetail extends ApiProject {
  coordLimeira: ApiPerson
  cancelled: { at: string; byName: string; reason: string } | null
  archived: { at: string } | null
  coordClient: ApiPerson | null
  stages: {
    phase: Phase
    startOn: string
    endOn: string
    realStartOn: string | null
    realEndOn: string | null
  }[]
  phases: {
    phase: string
    approvedAt: string | null
    responseAction: string | null
    responseNotes: string | null
  }[]
}

export interface ApiScheduleDetail extends ApiSchedule {
  rows: (ApiSchedule['rows'][number] & {
    plannedStartOn: string
    plannedEndOn: string
    forecastStartOn: string
  })[]
}

export type ApiPhaseStatus =
  | 'unavailable'
  | 'available'
  | 'in_approval'
  | 'adjustments_requested'
  | 'approved'

export interface ApiRevision {
  code: string
  state: 'shared' | 'published'
  sharedOn: string
  originCode: string | null
  files: {
    discipline: string | null
    fileId: string
    /** Conversion to `.frag`; the reader opens the IFC itself until it is `done`. */
    conversion: 'pending' | 'running' | 'done' | 'failed' | null
  }[]
  thumbnailFileId: string | null
}

export interface ApiSheetSet {
  discipline: string
  rev: number
  state: 'S3' | 'A2'
  issuedOn: string
  responsibleName: string
  declaration: { by: string; at: string; origin: string } | null
  sheets: { code: string; title: string; fileId: string | null }[]
}

export interface ApiPhaseDetail {
  phase: Phase
  status: ApiPhaseStatus
  approvedAt: string | null
  approvalDueOn: string | null
  adjustments: { notes: string; at: string } | null
  blockingNotes: number
  revisions: ApiRevision[]
  sets: ApiSheetSet[]
}

export interface ApiDocument {
  code: string
  name: string
  group: 'preliminary' | 'complementary'
  category: string | null
  rev: number
  side: 'limeira' | 'client'
  pending: boolean
  deliveredOn: string | null
  author: { name: string; registration: string | null } | null
  review: 'none' | 'pending' | 'approved' | 'returned'
  reviewDueOn: string | null
  returnReason: string | null
  files: { id: string; name: string }[]
}

export interface ApiNote {
  id: string
  code: string
  kind: 'comment' | 'question' | 'issue'
  title: string
  body: string
  authorName: string
  createdAt: string
  status: 'open' | 'answered' | 'sent' | 'addressed' | 'closed'
  phase: Phase
  revisionCode: string | null
  sheetCode: string | null
  sheetTitle: string | null
  addressedInRevision: string | null
  deadline: string | null
  actions: { reply: boolean; address: boolean; close: boolean; yourTurn: boolean }
  replies: {
    ord: number
    authorId: string
    authorName: string
    at: string
    text: string
    side: string
  }[]
  view: ApiNoteView | null
}

/** Camera, elements, layers and section plane of a note on the model (spec RN-NOT-09). */
export interface ApiNoteView {
  camera?: { position: number[]; target: number[]; up?: number[]; fov?: number }
  guids?: string[]
  layers?: Record<string, number>
  section?: { normal: number[]; constant: number }
}

export interface ApiReplanning {
  id: string
  status: 'pending' | 'approved' | 'refused'
  reason: string
  proposedBy: string
  proposedAt: string
  stages: { phase: Phase; startOn: string; endOn: string; newStartOn: string; newEndOn: string }[]
  endBefore: string
  endAfter: string
  asksAcknowledgement: boolean
  decidedAt: string | null
  acknowledgement: { by: string; at: string } | null
}

export interface ApiLogEntry {
  id: number
  at: string
  side: 'limeira' | 'client' | 'system'
  who: string
  kind: string
  text: string
}

/** Everything the screen of one project is drawn from. */
export interface ProjectBundle {
  project: ApiProjectDetail
  schedule: ApiScheduleDetail
  pendings: ApiPendings
  phases: ApiPhaseDetail[]
  documents: ApiDocument[]
  notes: ApiNote[]
  replannings: ApiReplanning[]
  log: ApiLogEntry[]
  /** The other projects of the person, for the switcher in the header. */
  siblings: { id: string; worksite: string }[]
}

export interface ProjectViewer {
  id: string
  isTeam: boolean
  isMaster: boolean
}

export type StageKey = 'preliminary' | 'conceptual' | 'basic' | 'executive' | 'complementary'

export interface StageItem {
  key: StageKey
  name: string
  situation: string
  tone: 'locked' | 'done' | 'waiting' | 'open'
}

export interface HeroView {
  id: string
  worksite: string
  subtitle: string
  isLate: boolean
  statusText: string
  percent: number
  coordinators: { role: string; name: string | null; email: string | null }[]
  facts: { label: string; value: string; delay: string | null }[]
  siblings: { id: string; worksite: string }[]
}

export interface PendingLine {
  key: string
  kind: string
  text: string
  deadline: string | null
  isUrgent: boolean
  /** Where to go in order to act on it: a stage or the schedule tab. */
  target: StageKey | 'schedule' | null
}

export interface PendingBox {
  title: string
  isLate: boolean
  lines: PendingLine[]
}

export interface ApprovalStep {
  label: string
  isDone: boolean
  /** What is written at the right of the step; empty when nothing. */
  tag: string
}

/** The box above a stage: the decision of the client or the deliveries of Limeira. */
export interface ApprovalBox {
  kind: 'approval' | 'sent' | 'deliveries'
  phase: Phase
  title: string
  side: string
  deadline: string
  steps: ApprovalStep[]
  text: string[]
  canDecide: boolean
  /** Why the approval is blocked; empty when it is not. */
  blockedReason: string
  approveLabel: string
  openNotes: number
}

export interface RevisionChip {
  code: string
  stateText: string
  isPublished: boolean
  isArchived: boolean
}

export interface FileLink {
  label: string
  href: string
}

export interface DisciplineOption {
  key: string
  name: string
}

/** What Limeira may do with the model of a stage. */
export interface ModelPublishing {
  /** `share` sends a new revision, `publish` names the approved one as C. */
  mode: 'share' | 'publish' | 'preliminary' | 'closed'
  phase: Phase
  /** The code the next write creates; empty when nothing is created. */
  nextCode: string
  hint: string
  /** Why the action cannot be done now; empty when it can. */
  blockedReason: string
  disciplines: DisciplineOption[]
}

/** What the file names of a set of sheets must say. */
export interface SheetNaming {
  projectId: string
  discipline: string
  revision: string
  /** An example of the file name the api accepts. */
  example: string
}

export interface SheetUpload extends SheetNaming {
  name: string
  /** Titles of the sheets already sent, by code, so a new revision keeps them. */
  titles: Record<string, string>
  /** Notes marked for the next revision of this discipline. */
  markedNotes: string[]
}

/** The stamped PDFs that release an approved set for the works. */
export interface ReleaseUpload extends SheetNaming {
  /** The approved revision the released set comes from. */
  approved: string
  /** The sheets of the approved set: all of them go out again, and nothing else. */
  codes: string[]
  declaration: string
}

export type SheetAction =
  | { kind: 'send'; label: string; blockedReason: string; upload: SheetUpload }
  | { kind: 'release'; label: string; blockedReason: string; upload: ReleaseUpload }

export interface NewDocument {
  group: ApiDocument['group']
  /** Empty when the group has no categories. */
  categories: { key: string; name: string }[]
  /** Without the project number. */
  suggestedCode: string
}

export interface NewDocumentDraft {
  name: string
  category: string
  code: string
  files: File[]
}

export interface IfcEntry {
  discipline: string
  file: File
}

export interface ModelView {
  title: string
  code: string
  revisions: RevisionChip[]
  selected: string | null
  info: string
  downloads: FileLink[]
  emptyText: string
  /** Null for the client. */
  publishing: ModelPublishing | null
  /** The 3D model of the selected revision; null while there is no file to open. */
  viewer: ModelViewer | null
}

export interface ModelViewer {
  phase: StageKey
  revision: string
  title: string
  disciplines: string
  thumbnail: string | null
  /** The person may draw the picture of this revision and it has none yet. */
  needsThumbnail: boolean
  noteCount: number
  yourTurnCount: number
}

export interface DocumentLine {
  code: string
  fullCode: string
  name: string
  meta: string
  status: string
  isPending: boolean
  files: FileLink[]
  history: { label: string; files: FileLink[] }[]
  canResend: boolean
  canConfer: boolean
  /** Label of the button by which Limeira sends a file; empty when it may not. */
  uploadLabel: string
}

export interface DocumentBlock {
  title: string
  emptyText: string
  lines: DocumentLine[]
  canSend: boolean
}

export interface SheetSetView {
  discipline: string
  name: string
  meta: string
  declaration: string
  zipHref: string | null
  history: { label: string; href: string }[]
  sheets: { code: string; title: string; href: string | null; notes: number }[]
  /** Null for the client, or when there is nothing to send. */
  action: SheetAction | null
}

export interface NoteView {
  id: string
  code: string
  kind: string
  title: string
  body: string
  status: string
  meta: string
  deadline: string
  isClosed: boolean
  isYourTurn: boolean
  replies: { key: number; author: string; at: string; text: string }[]
  canReply: boolean
  canAddress: boolean
  canClose: boolean
  /** A note on the model of a stage, which the reader can show. */
  isOnModel: boolean
}

export interface GanttBar {
  left: number
  width: number
  kind: 'planned' | 'done' | 'progress' | 'forecast' | 'late'
  title: string
}

export interface GanttView {
  today: number
  months: { left: number; label: string }[]
  rows: { name: string; text: string; isLate: boolean; bars: GanttBar[] }[]
}

export interface ScheduleView {
  percent: number
  isLate: boolean
  message: string
  facts: { label: string; value: string }[]
  gantt: GanttView
}

export interface ReplanningView {
  id: string
  title: string
  meta: string
  summary: string
  rows: { name: string; before: string; after: string }[]
  canAcknowledge: boolean
}

export interface Banner {
  key: string
  title: string
  text: string
  isAlert: boolean
}

export interface ContactView {
  title: string
  text: string
  whatsapp: string | null
  email: string | null
}

export interface LogLine {
  id: number
  at: string
  who: string
  side: ApiLogEntry['side']
  tag: string
  type: string
  text: string
}

export interface StageContent {
  key: StageKey
  name: string
  eyebrow: string
  description: string
  chip: { label: string; isDone: boolean } | null
  /** Notes shown under the description: publication still to come, approval remarks. */
  remarks: string[]
  approval: ApprovalBox | null
  model: ModelView | null
  documents: DocumentBlock[]
  newDocument: NewDocument | null
  references: string[]
  sheets: SheetSetView[]
  notes: NoteView[] | null
  canWriteNotes: boolean
}

/** One dialog shape per kind, so each kind can be picked out of the union. */
type DialogOf<K, Fields> = K extends string ? { kind: K; title: string } & Fields : never

/** What the person asked to do and still has to confirm. */
export type ProjectDialog =
  | DialogOf<'approve' | 'adjust', { phase: Phase }>
  | DialogOf<'reply' | 'close' | 'address', { noteId: string }>
  | DialogOf<'note', { phase: Phase; sheetCode: string | null }>
  | DialogOf<'send', { code: string | null; description: string }>
  | DialogOf<'ifc', { publishing: ModelPublishing; discipline: string | null }>
  | DialogOf<'publishModel', { phase: Phase; description: string }>
  | DialogOf<'publishPreliminary', { description: string }>
  | DialogOf<'sheets', { upload: SheetUpload }>
  | DialogOf<'release', { upload: ReleaseUpload }>
  | DialogOf<'newDocument', { spec: NewDocument }>
  | DialogOf<'accept' | 'refuse', { code: string }>
  | DialogOf<'cancel', unknown>

export interface NoteDraft {
  kind: ApiNote['kind']
  title: string
  body: string
}
