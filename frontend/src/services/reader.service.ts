/** What the portal tells the IFC reader and what it does with the requests that come back. */

import { READER_NOTE_KINDS } from '@constants/reader.constants'
import { DISCIPLINE_NAME, NOTE_KIND_LABEL, STAGES } from '@constants/stage.constants'
import type {
  ApiNote,
  ApiNoteView,
  ProjectBundle,
  ProjectViewer,
} from '@typings/project-view.types'
import type {
  ReaderAnswer,
  ReaderCamera,
  ReaderContext,
  ReaderFile,
  ReaderMessage,
  ReaderNewNote,
  ReaderNote,
  ReaderOpening,
  ReaderPermission,
  ReaderSection,
} from '@typings/reader.types'
import { formatDate } from '@utils/date.utils'
import { getErrorMessage } from './error.service'
import { decides } from './project-overview.service'
import { coordinates } from './project-publishing.service'
import { canWriteNotes, modelContainer, noteStatus, sortNotes } from './project-stage.service'
import { addressNote, closeNote, createNote, fileUrl, replyToNote } from './project-view.service'

/** Business days Limeira takes to answer a note on the model. */
const ANSWER_DAYS = 2
const TITLE_MAX = 120
const TEXT_MAX = 4000
const GUIDS_MAX = 500
const LAYERS_MAX = 50
const LAYER_NAME_MAX = 80
const FOV = { min: 1, max: 179 }
const GUID_PATTERN = /^[A-Za-z0-9_$]{1,64}$/

type NoteKind = keyof typeof READER_NOTE_KINDS

const NOTE_KINDS: NoteKind[] = ['comment', 'question', 'issue']

function phaseNotes(bundle: ProjectBundle, context: ReaderContext): ApiNote[] {
  return sortNotes(bundle.notes.filter((note) => note.phase === context.phase && !note.sheetCode))
}

export function buildReaderFiles(bundle: ProjectBundle, context: ReaderContext): ReaderFile[] {
  const detail = bundle.phases.find((phase) => phase.phase === context.phase)
  const revision = detail?.revisions.find((item) => item.code === context.revision)
  const container = modelContainer(context.phase)
  if (!revision || !container) return []
  const whole = context.phase === 'preliminary' ? 'Terreno e concessionárias' : 'Modelo federado'
  return revision.files.map((file) => {
    const isConverted = file.conversion === 'done'
    const name = [bundle.project.id, container.code, file.discipline, revision.code]
      .filter(Boolean)
      .join('-')
    return {
      nome: `${name}.${isConverted ? 'frag' : 'ifc'}`,
      rotulo: file.discipline ? (DISCIPLINE_NAME[file.discipline] ?? file.discipline) : whole,
      url: isConverted ? `${fileUrl(file.fileId)}/fragments` : fileUrl(file.fileId, true),
    }
  })
}

/** Notes may be written only on the working revision of a stage that is still open. */
export function buildReaderPermission(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  context: ReaderContext,
): ReaderPermission {
  const detail = bundle.phases.find((phase) => phase.phase === context.phase)
  const working = detail?.revisions.filter((item) => item.state === 'shared').at(-1)?.code
  const hasRole = viewer.isTeam ? coordinates(bundle, viewer) : decides(bundle, viewer)

  let reason = ''
  if (bundle.project.cancelled) {
    reason = 'Projeto cancelado: só consulta e download.'
  } else if (!hasRole) {
    reason = viewer.isTeam
      ? 'Perguntas ao cliente são feitas pelo coordenador da Limeira do projeto.'
      : 'Notas e comentários são feitos pelo coordenador do projeto.'
  } else if (!canWriteNotes(bundle, viewer, context.phase) || context.revision !== working) {
    reason = 'Notas só podem ser feitas na revisão de trabalho (P) de uma etapa em andamento.'
  }

  const help = viewer.isTeam
    ? `Nota para o cliente responder, na revisão ${context.revision}. Posicione o modelo, selecione os elementos e use “+ Nova nota”.`
    : `Posicione o modelo, selecione os elementos e use “+ Nova nota”: a nota entra na revisão ${context.revision} e a Limeira responde em até ${ANSWER_DAYS} dias úteis.`

  return {
    pode: !reason,
    motivo: reason,
    ajuda: help,
    tipos: NOTE_KINDS.map((kind) => ({
      id: READER_NOTE_KINDS[kind],
      nome: NOTE_KIND_LABEL[kind],
    })),
    padrao: READER_NOTE_KINDS[viewer.isTeam ? 'question' : 'comment'],
    limeira: viewer.isTeam,
    rev: context.revision,
  }
}

function toCamera(view: ApiNoteView | null): ReaderCamera | null {
  const camera = view?.camera
  if (!camera) return null
  return { pos: camera.position, alvo: camera.target, up: camera.up, fov: camera.fov }
}

export function buildReaderNotes(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  context: ReaderContext,
): ReaderNote[] {
  // A cancelled project is read only: the reader shows no action.
  const isOpen = !bundle.project.cancelled
  return phaseNotes(bundle, context).map((note) => {
    const section = note.view?.section
    const isClosed = note.status === 'closed'
    return {
      // The reader shows the id on screen, so it is the code people know the note by.
      id: note.code,
      titulo: note.title,
      tipo: READER_NOTE_KINDS[note.kind],
      tipoNome: NOTE_KIND_LABEL[note.kind],
      status: noteStatus(note),
      encerrada: isClosed,
      autor: note.authorName,
      data: formatDate(note.createdAt),
      rev: note.revisionCode ?? '',
      obs: note.body === note.title ? '' : note.body,
      elemento: '',
      foto: null,
      vista: toCamera(note.view),
      guids: note.view?.guids ?? [],
      camadas: note.view?.layers ?? {},
      corte: section ? { n: section.normal, c: section.constant } : null,
      respostas: note.replies.map((reply) => ({
        autor: reply.authorName,
        data: formatDate(reply.at),
        texto: reply.text,
        voce: reply.authorId === viewer.id,
      })),
      atendidaEm: note.addressedInRevision ?? '',
      prazo: note.deadline && !isClosed ? formatDate(note.deadline) : '',
      suaVez: isOpen && note.actions.yourTurn,
      acoes: {
        responder: isOpen && note.actions.reply,
        atender: isOpen && note.actions.address,
        encerrar: isOpen && note.actions.close,
        // Comparing needs the photo of the note, which the api does not keep.
        comparar: false,
      },
    }
  })
}

export function buildReaderOpening(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  context: ReaderContext,
  userName: string,
  isOwnWindow: boolean,
): ReaderOpening {
  return {
    titulo: 'Leitor IFC',
    subtitulo: `${bundle.project.id} ${bundle.project.worksite} · ${describeRevision(context)}`,
    usuario: userName,
    arquivos: buildReaderFiles(bundle, context),
    nota: buildReaderPermission(bundle, viewer, context),
    notas: buildReaderNotes(bundle, viewer, context),
    irPara: context.noteCode,
    foco: context.showNotes ? 'notas' : null,
    vista: context.vista,
    guids: context.guids,
    janela: isOwnWindow,
  }
}

export function describeRevision(context: ReaderContext): string {
  const stage = STAGES.find((item) => item.key === context.phase)?.name ?? ''
  return `${stage} · revisão ${context.revision}`
}

// Everything below reads what arrives from the reader's window: nothing is trusted.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isVector(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === 3 && value.every(isNumber)
}

function readCamera(value: unknown): ReaderCamera | null {
  if (!isRecord(value) || !isVector(value.pos) || !isVector(value.alvo)) return null
  return {
    pos: value.pos,
    alvo: value.alvo,
    up: isVector(value.up) ? value.up : undefined,
    fov: isNumber(value.fov) ? Math.min(FOV.max, Math.max(FOV.min, value.fov)) : undefined,
  }
}

function readSection(value: unknown): ReaderSection | null {
  if (!isRecord(value) || !isVector(value.n) || !isNumber(value.c)) return null
  return value.n.some((part) => part !== 0) ? { n: value.n, c: value.c } : null
}

function readGuids(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string' && GUID_PATTERN.test(item))
    .slice(0, GUIDS_MAX)
}

function readLayers(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {}
  const layers = Object.entries(value).flatMap(([name, opacity]) => {
    const key = name.replace(/["<>`]/g, '').slice(0, LAYER_NAME_MAX)
    return key && isNumber(opacity) ? [[key, Math.min(100, Math.max(0, opacity))] as const] : []
  })
  return Object.fromEntries(layers.slice(0, LAYERS_MAX))
}

function readImage(value: unknown): string | null {
  const image = text(value)
  return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(image) ? image : null
}

export function parseReaderMessage(data: unknown): ReaderMessage | null {
  if (!isRecord(data) || data.cde !== 'leitor') return null
  const request = isNumber(data.pedido) ? data.pedido : 0
  switch (data.tipo) {
    case 'pronto':
    case 'atualizar':
    case 'fechar':
      return { tipo: data.tipo }
    case 'criar-nota':
      return {
        tipo: data.tipo,
        pedido: request,
        titulo: text(data.titulo).trim().slice(0, TITLE_MAX),
        obs: text(data.obs).trim().slice(0, TEXT_MAX),
        tipoNota: text(data.tipoNota),
        vista: readCamera(data.vista),
        guids: readGuids(data.guids),
        camadas: readLayers(data.camadas),
        corte: readSection(data.corte),
      }
    case 'acao-nota':
      return {
        tipo: data.tipo,
        pedido: request,
        id: text(data.id),
        acao: text(data.acao),
        texto: text(data.texto).trim().slice(0, TEXT_MAX),
      }
    case 'janela-propria':
      return { tipo: data.tipo, vista: readCamera(data.vista), guids: readGuids(data.guids) }
    case 'tarefa-feita':
      return { tipo: data.tipo, miniatura: readImage(data.miniatura) }
    default:
      return null
  }
}

function toApiView(note: ReaderNewNote): ApiNoteView {
  const { vista, corte } = note
  return {
    camera: vista
      ? { position: vista.pos, target: vista.alvo, up: vista.up, fov: vista.fov }
      : undefined,
    guids: note.guids,
    layers: note.camadas,
    section: corte ? { normal: corte.n, constant: corte.c } : undefined,
  }
}

const refused = (mensagem: string): ReaderAnswer => ({ ok: false, mensagem })
const denied = () => refused('Esta ação não está disponível para você nesta nota.')

export async function createReaderNote(
  bundle: ProjectBundle,
  viewer: ProjectViewer,
  context: ReaderContext,
  note: ReaderNewNote,
): Promise<ReaderAnswer> {
  const permission = buildReaderPermission(bundle, viewer, context)
  if (!permission.pode) return refused(permission.motivo)
  if (!note.titulo) return refused('Dê um título para a nota.')
  const kind =
    NOTE_KINDS.find((item) => READER_NOTE_KINDS[item] === note.tipoNota) ??
    (viewer.isTeam ? 'question' : 'comment')
  try {
    await createNote(context.projectId, {
      kind,
      title: note.titulo,
      // The api asks for a text; the reader lets the title say it all.
      body: note.obs || note.titulo,
      phase: context.phase,
      view: toApiView(note),
    })
  } catch (error) {
    return refused(getErrorMessage(error))
  }
  const mensagem = viewer.isTeam
    ? 'Nota enviada ao cliente.'
    : `Nota registrada: a Limeira responde em até ${ANSWER_DAYS} dias úteis.`
  return { ok: true, mensagem }
}

interface NoteRequest {
  id: string
  acao: string
  texto: string
}

/** What each action of the reader needs and writes. */
const ACTIONS: Record<string, (note: ApiNote, text: string) => Promise<ReaderAnswer>> = {
  responder: async (note, text) => {
    if (!note.actions.reply) return denied()
    if (!text) return refused('Escreva a resposta.')
    await replyToNote(note.id, text)
    return { ok: true, mensagem: 'Resposta enviada.' }
  },
  atender: async (note, text) => {
    if (!note.actions.address) return denied()
    // The api keeps no text with this action: better to say so than to lose it.
    if (text) {
      return refused('“Atender na próxima revisão” não leva texto: apague a resposta e repita.')
    }
    await addressNote(note.id)
    return { ok: true, mensagem: 'Nota marcada para a próxima revisão.' }
  },
  encerrar: async (note) => {
    if (!note.actions.close) return denied()
    await closeNote(note.id)
    return { ok: true, mensagem: 'Nota encerrada.' }
  },
}

export async function actOnReaderNote(
  bundle: ProjectBundle,
  context: ReaderContext,
  request: NoteRequest,
): Promise<ReaderAnswer> {
  const note = phaseNotes(bundle, context).find((item) => item.code === request.id)
  if (!note) return refused('A nota não está mais nesta etapa.')
  const act = ACTIONS[request.acao]
  if (!act || bundle.project.cancelled) return denied()
  try {
    return await act(note, request.texto)
  } catch (error) {
    return refused(getErrorMessage(error))
  }
}
