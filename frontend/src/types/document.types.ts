import type { DocumentCategory, DocumentGroup, DocumentReview } from '@constants/status.constants'

export interface DocumentFile {
  name: string
  version: number
  uploadedAt: string
  sizeMb: number
}

/** `DocumentResponse`. */
export interface ProjectDocument {
  id: string
  code: string
  name: string
  group: DocumentGroup
  category: DocumentCategory | null
  rev: string | null
  /** Who delivers it: the client sends `REQ-` documents, Limeira the rest. */
  side: 'limeira' | 'client'
  pending: string | null
  deliveredOn: string | null
  author: { name: string; registration: string } | null
  review: DocumentReview | null
  reviewDueOn: string | null
  returnReason: string
  files: DocumentFile[]
}
