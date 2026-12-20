import { ApiError } from '@services/error.service'
import { clone, wait } from '@services/mocks/clock.mock'
import { appendLog, db, requireProject } from '@services/mocks/db.mock'
import { stateOf, toNote } from '@services/mocks/derive.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import type { NoteRecord } from '@services/mocks/workspace.mock'
import { canWriteNotes, isLimeiraCoordinator, isTeam } from '@services/permission.service'
import type { Note, NoteInput } from '@typings/note.types'
import { addBusinessDays, todayIso } from '@utils/date.utils'

function requireNote(noteId: string): NoteRecord {
  const note = db.notes.find((item) => item.id === noteId)
  if (!note) throw new ApiError('not_found', 'Nota não encontrada.')
  return note
}

/** `GET /projects/{id}/notes`. */
export async function fetchNotes(projectId: string): Promise<Note[]> {
  await wait(140)
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  return clone(
    db.notes
      .filter((item) => item.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((item) => toNote(item, project, actor)),
  )
}

/** `POST /projects/{id}/notes`. */
export async function createNote(projectId: string, input: NoteInput): Promise<void> {
  await wait()
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  if (!canWriteNotes(actor, project))
    throw new ApiError('forbidden', 'Só o coordenador do projeto pode fazer notas.')
  if (!input.title.trim()) throw new ApiError('title_required', 'Dê um título para a nota.')
  const sequence = db.notes.filter((item) => item.projectId === projectId).length + 1
  const code = `${projectId}-${String(sequence).padStart(4, '0')}`
  const revision = stateOf(projectId, input.phase).revisions.at(-1)
  db.notes.push({
    id: code,
    code,
    projectId,
    kind: input.kind,
    title: input.title.trim(),
    body: input.body.trim(),
    authorName: actor.name,
    createdAt: todayIso(),
    fromLimeira: isTeam(actor),
    status: 'open',
    turn: 'limeira',
    phase: input.phase,
    revisionCode: revision?.code ?? null,
    sheetCode: input.sheetCode ?? null,
    sheetTitle: null,
    requestedAt: null,
    addressedInRevision: null,
    closedAt: null,
    deadline: addBusinessDays(todayIso(), input.phase === 'executive' ? 5 : 2),
    replies: [],
  })
  appendLog(projectId, 'note', `Nota “${input.title.trim()}” criada.`, actor.name)
}

/** `POST /notes/{id}/replies`. */
export async function replyToNote(noteId: string, text: string): Promise<void> {
  await wait()
  const actor = requireMockUser()
  const note = requireNote(noteId)
  const project = requireProject(note.projectId, actor)
  if (!canWriteNotes(actor, project))
    throw new ApiError('forbidden', 'Você não pode responder esta nota.')
  if (!text.trim()) throw new ApiError('text_required', 'Escreva a resposta.')
  note.replies.push({
    ord: note.replies.length + 1,
    authorName: actor.name,
    at: todayIso(),
    text: text.trim(),
    side: actor.side,
  })
  if (isTeam(actor)) {
    note.status = 'answered'
    note.turn = 'client'
  } else {
    note.status = 'open'
    note.turn = 'limeira'
    note.deadline = addBusinessDays(todayIso(), 2)
  }
}

/** `POST /notes/{id}/address`: Limeira says the note was handled in a new revision. */
export async function addressNote(noteId: string, text: string): Promise<void> {
  await wait()
  const actor = requireMockUser()
  const note = requireNote(noteId)
  const project = requireProject(note.projectId, actor)
  if (!isLimeiraCoordinator(actor, project))
    throw new ApiError('forbidden', 'Só a coordenação da Limeira atende notas.')
  note.replies.push({
    ord: note.replies.length + 1,
    authorName: actor.name,
    at: todayIso(),
    text: text.trim() || 'Ajuste feito na revisão atual.',
    side: 'limeira',
  })
  note.status = 'addressed'
  note.turn = 'client'
  note.addressedInRevision = stateOf(note.projectId, note.phase).revisions.at(-1)?.code ?? null
}

/** `POST /notes/{id}/close`. */
export async function closeNote(noteId: string): Promise<void> {
  await wait()
  const actor = requireMockUser()
  const note = requireNote(noteId)
  const project = requireProject(note.projectId, actor)
  if (!canWriteNotes(actor, project))
    throw new ApiError('forbidden', 'Você não pode encerrar esta nota.')
  note.status = 'closed'
  note.turn = 'none'
  note.closedAt = todayIso()
  appendLog(note.projectId, 'note', `Nota “${note.title}” encerrada.`, actor.name)
}
