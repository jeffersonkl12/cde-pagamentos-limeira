/**
 * Messages exchanged with the IFC reader (`reader/src/portal.ts`, spec Annex 18.7).
 * The Portuguese names are the reader's contract: change them only with the reader.
 */
import type { StageKey } from '@typings/project-view.types'

/** The revision a reader window shows, and where to take the person inside it. */
export interface ReaderContext {
  projectId: string
  phase: StageKey
  revision: string
  /** Code of the note to open. */
  noteCode: string | null
  /** Opens the list of notes. */
  showNotes: boolean
  /** Camera and selection carried over to a window of its own. */
  vista: ReaderCamera | null
  guids: string[]
}

export interface ReaderCamera {
  pos: number[]
  alvo: number[]
  up?: number[]
  fov?: number
}

export interface ReaderSection {
  n: number[]
  c: number
}

export interface ReaderFile {
  nome: string
  rotulo: string
  url: string
}

export interface ReaderPermission {
  pode: boolean
  motivo: string
  ajuda: string
  tipos: { id: string; nome: string }[]
  padrao: string
  limeira: boolean
  rev: string
}

export interface ReaderNote {
  id: string
  titulo: string
  tipo: string
  tipoNome: string
  status: string
  encerrada: boolean
  autor: string
  data: string
  rev: string
  obs: string
  elemento: string
  foto: null
  vista: ReaderCamera | null
  guids: string[]
  camadas: Record<string, number>
  corte: ReaderSection | null
  respostas: { autor: string; data: string; texto: string; voce: boolean }[]
  atendidaEm: string
  prazo: string
  suaVez: boolean
  acoes: { responder: boolean; atender: boolean; encerrar: boolean; comparar: boolean }
}

export interface ReaderOpening {
  titulo: string
  subtitulo: string
  usuario: string
  arquivos: ReaderFile[]
  nota: ReaderPermission
  notas: ReaderNote[]
  irPara: string | null
  foco: 'notas' | null
  vista: ReaderCamera | null
  guids: string[]
  janela: boolean
  /** Work done out of sight: the reader draws the picture of the model and leaves. */
  tarefa?: { miniatura: boolean }
}

export interface ReaderNewNote {
  titulo: string
  obs: string
  tipoNota: string
  vista: ReaderCamera | null
  guids: string[]
  camadas: Record<string, number>
  corte: ReaderSection | null
}

/** What the reader asks the portal. */
export type ReaderMessage =
  | { tipo: 'pronto' | 'atualizar' | 'fechar' }
  | ({ tipo: 'criar-nota'; pedido: number } & ReaderNewNote)
  | { tipo: 'acao-nota'; pedido: number; id: string; acao: string; texto: string }
  | { tipo: 'janela-propria'; vista: ReaderCamera | null; guids: string[] }
  | { tipo: 'tarefa-feita'; miniatura: string | null }

export interface ReaderAnswer {
  ok: boolean
  mensagem: string
}
