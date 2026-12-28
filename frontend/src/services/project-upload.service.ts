/** Sends files to the api and publishes what Limeira or the client delivers. */
import { http } from '@boot/http.boot'
import type {
  IfcEntry,
  NewDocumentDraft,
  ReleaseUpload,
  SheetUpload,
} from '@typings/project-view.types'
import { uploadFile } from './file-upload.service'
import {
  readReleaseFiles,
  readSheetFiles,
  requireDocumentCode,
  requireOneFilePerDiscipline,
} from './project-publishing.service'

type Purpose = 'model' | 'sheet' | 'document' | 'thumbnail'

function uploadProjectFile(projectId: string, purpose: Purpose, file: File): Promise<string> {
  return uploadFile({ purpose, projectId }, file)
}

// One at a time: a failure stops the rest instead of leaving several half sent.
async function uploadAll(projectId: string, files: File[]): Promise<string[]> {
  const ids: string[] = []
  for (const file of files) ids.push(await uploadProjectFile(projectId, 'document', file))
  return ids
}

/** A new file from the client for the preliminary study; Limeira checks it. */
export async function sendClientDocument(
  projectId: string,
  name: string,
  files: File[],
): Promise<void> {
  const fileIds = await uploadAll(projectId, files)
  await http.post(`/projects/${projectId}/documents`, { name, group: 'preliminary', fileIds })
}

export async function sendDocumentVersion(
  projectId: string,
  code: string,
  files: File[],
): Promise<void> {
  const fileIds = await uploadAll(projectId, files)
  await http.post(`/projects/${projectId}/documents/${encodeURIComponent(code)}/files`, { fileIds })
}

/** A new document of Limeira; the code is typed without the project number. */
export async function createLimeiraDocument(
  projectId: string,
  group: string,
  draft: NewDocumentDraft,
): Promise<void> {
  requireDocumentCode(draft.code)
  const fileIds = await uploadAll(projectId, draft.files)
  await http.post(`/projects/${projectId}/documents`, {
    name: draft.name,
    group,
    category: draft.category || undefined,
    code: `${projectId}-${draft.code}`,
    fileIds,
  })
}

/** A new revision P of the model, for the client's approval. */
export async function sendModelRevision(
  projectId: string,
  phase: string,
  entries: IfcEntry[],
): Promise<void> {
  requireOneFilePerDiscipline(entries)
  const ifc: { discipline: string; fileId: string }[] = []
  for (const entry of entries) {
    const fileId = await uploadProjectFile(projectId, 'model', entry.file)
    ifc.push({ discipline: entry.discipline, fileId })
  }
  await http.post(`/projects/${projectId}/models/${phase}/revisions`, { ifc })
}

export async function publishModel(projectId: string, phase: string): Promise<void> {
  await http.post(`/projects/${projectId}/models/${phase}/publish-c`)
}

export async function publishPreliminary(projectId: string): Promise<void> {
  await http.post(`/projects/${projectId}/phases/preliminary/publish`)
}

export async function sendSheets(
  projectId: string,
  upload: SheetUpload,
  files: File[],
): Promise<void> {
  const sheets = []
  for (const sheet of readSheetFiles(upload, files)) {
    const fileId = await uploadProjectFile(projectId, 'sheet', sheet.file)
    sheets.push({ code: sheet.code, title: sheet.title, fileId })
  }
  await http.post(`/projects/${projectId}/executive/sets`, {
    discipline: upload.discipline,
    sheets,
  })
}

/** Releases the approved sheets for the works (A2): the stamped PDFs, with the declaration. */
export async function releaseSheets(
  projectId: string,
  upload: ReleaseUpload,
  files: File[],
): Promise<void> {
  const sheets = []
  for (const sheet of readReleaseFiles(upload, files)) {
    const fileId = await uploadProjectFile(projectId, 'sheet', sheet.file)
    sheets.push({ code: sheet.code, fileId })
  }
  await http.post(`/projects/${projectId}/executive/sets/${upload.discipline}/publish-a2`, {
    onlyStampChanged: true,
    sheets,
  })
}

/** The picture the reader drew of a revision, as the `data:` address it sends. */
export async function saveModelThumbnail(
  projectId: string,
  phase: string,
  revision: string,
  image: string,
): Promise<void> {
  const [header = '', content = ''] = image.split(',')
  const type = header.includes('image/png') ? 'image/png' : 'image/jpeg'
  // Decoded by hand: the content policy of the portal does not fetch `data:` addresses.
  const bytes = Uint8Array.from(atob(content), (character) => character.charCodeAt(0))
  const name = `thumbnail-${revision}.${type === 'image/png' ? 'png' : 'jpg'}`
  const fileId = await uploadProjectFile(projectId, 'thumbnail', new File([bytes], name, { type }))
  const path = `/projects/${projectId}/models/${phase}/revisions/${revision}/thumbnail`
  await http.post(path, { fileId })
}
