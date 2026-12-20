import type { Phase } from '@constants/phase.constants'
import type { NoteKind, NoteStatus, NoteTurn } from '@constants/status.constants'

export interface NoteReply {
  ord: number
  authorName: string
  at: string
  text: string
  side: 'limeira' | 'client'
}

/** What the current user may do with a note (computed by the server). */
export interface NoteActions {
  reply: boolean
  address: boolean
  close: boolean
  confer: boolean
}

/** `NoteResponse`. */
export interface Note {
  id: string
  code: string
  kind: NoteKind
  title: string
  body: string
  authorName: string
  createdAt: string
  fromLimeira: boolean
  status: NoteStatus
  turn: NoteTurn
  phase: Phase
  revisionCode: string | null
  sheetCode: string | null
  sheetTitle: string | null
  requestedAt: string | null
  addressedInRevision: string | null
  closedAt: string | null
  deadline: string | null
  actions: NoteActions
  replies: NoteReply[]
}

export interface NoteInput {
  kind: NoteKind
  title: string
  body: string
  phase: Phase
  sheetCode?: string
}
