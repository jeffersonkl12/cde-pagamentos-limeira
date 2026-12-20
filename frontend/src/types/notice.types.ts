export type NoticeKind =
  | 'approval'
  | 'note'
  | 'document'
  | 'payment'
  | 'proposal'
  | 'project'
  | 'info'

/** An in-portal notice (the bell). */
export interface Notice {
  id: string
  kind: NoticeKind
  title: string
  body: string
  createdAt: string
  read: boolean
  path: string
}
