import { ApiError } from '@services/error.service'
import { clone, wait } from '@services/mocks/clock.mock'
import { appendLog, db, requireProject } from '@services/mocks/db.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { isLimeiraCoordinator } from '@services/permission.service'
import type { ProjectDocument } from '@typings/document.types'
import { addBusinessDays, todayIso } from '@utils/date.utils'

function requireDocument(projectId: string, documentId: string): ProjectDocument {
  const found = (db.documents[projectId] ?? []).find((item) => item.id === documentId)
  if (!found) throw new ApiError('not_found', 'Documento não encontrado.')
  return found
}

/** `GET /projects/{id}/documents`. */
export async function fetchDocuments(projectId: string): Promise<ProjectDocument[]> {
  await wait(140)
  requireProject(projectId, requireMockUser())
  return clone(db.documents[projectId] ?? [])
}

/** `POST /projects/{id}/documents/{code}/files`: the client sends (or re-sends) one of its documents. */
export async function uploadDocumentFile(
  projectId: string,
  documentId: string,
  fileName: string,
): Promise<void> {
  await wait(500)
  const actor = requireMockUser()
  requireProject(projectId, actor)
  const document = requireDocument(projectId, documentId)
  const version = document.files.length + 1
  document.files.push({ name: fileName, version, uploadedAt: todayIso(), sizeMb: 3 })
  document.rev = `P${String(version).padStart(2, '0')}`
  document.deliveredOn = todayIso()
  if (document.side === 'client') {
    document.review = 'pending'
    document.reviewDueOn = addBusinessDays(todayIso(), 2)
    document.returnReason = ''
  }
  appendLog(projectId, 'note', `Arquivo “${document.name}” enviado.`, actor.name)
}

/** `POST /projects/{id}/documents/{code}/confer`: Limeira approves or returns a client document. */
export async function conferDocument(
  projectId: string,
  documentId: string,
  decision: 'approved' | 'returned',
  reason: string,
): Promise<void> {
  await wait()
  const actor = requireMockUser()
  const project = requireProject(projectId, actor)
  if (!isLimeiraCoordinator(actor, project))
    throw new ApiError('forbidden', 'Só a coordenação da Limeira confere documentos.')
  if (decision === 'returned' && !reason.trim())
    throw new ApiError('reason_required', 'Explique o que falta para o cliente reenviar.')
  const document = requireDocument(projectId, documentId)
  document.review = decision
  document.returnReason = decision === 'returned' ? reason.trim() : ''
  document.reviewDueOn = null
}
