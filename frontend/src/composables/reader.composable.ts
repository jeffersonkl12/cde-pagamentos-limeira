/** The IFC reader of the project screen: opens it and answers what it asks. */
import {
  READER_URL,
  READER_VIEW_WAIT_MS,
  READER_WINDOW_FEATURES,
  READER_WINDOW_NAME,
} from '@constants/reader.constants'
import {
  actOnReaderNote,
  buildReaderNotes,
  buildReaderOpening,
  buildReaderPermission,
  createReaderNote,
  describeRevision,
  parseReaderMessage,
} from '@services/reader.service'
import type { ProjectBundle, ProjectViewer, StageKey } from '@typings/project-view.types'
import type { ReaderCamera, ReaderContext, ReaderMessage } from '@typings/reader.types'
import { useEventListener } from '@vueuse/core'
import { computed, shallowRef, watch } from 'vue'
import { toast } from 'vue-sonner'

interface ReaderSource {
  bundle: () => ProjectBundle | null
  viewer: () => ProjectViewer
  userName: () => string
  reload: () => Promise<void>
}

interface ReaderWindow {
  target: Window
  context: ReaderContext
}

export interface ReaderRequest {
  phase: StageKey
  revision: string
  noteCode?: string
  showNotes?: boolean
}

function send(target: Window, message: object): void {
  target.postMessage({ ...message, cde: 'leitor' }, window.location.origin)
}

export function useReader(source: ReaderSource) {
  /** What the dialog over the portal shows; null while it is closed. */
  const inFrame = shallowRef<ReaderContext | null>(null)
  const frame = shallowRef<Window | null>(null)
  let ownWindow: ReaderWindow | null = null
  let detaching: (ReaderWindow & { timer: number }) | null = null

  /** The project on screen, when it is still the one the reader was opened from. */
  function bundleOf(context: ReaderContext): ProjectBundle | null {
    const bundle = source.bundle()
    return bundle?.project.id === context.projectId ? bundle : null
  }

  function contextFor(request: ReaderRequest): ReaderContext | null {
    const bundle = source.bundle()
    if (!bundle) return null
    return {
      projectId: bundle.project.id,
      phase: request.phase,
      revision: request.revision,
      noteCode: request.noteCode ?? null,
      showNotes: request.showNotes ?? false,
      vista: null,
      guids: [],
    }
  }

  function open(request: ReaderRequest): void {
    inFrame.value = contextFor(request)
  }

  function close(): void {
    inFrame.value = null
  }

  /** The window has to open during the click, or the browser blocks it. */
  function newWindow(url: string): Window | null {
    const opened = window.open(url, READER_WINDOW_NAME, READER_WINDOW_FEATURES)
    if (!opened) toast.error('O navegador bloqueou a janela. Permita janelas deste site.')
    return opened
  }

  function openWindow(request: ReaderRequest): void {
    const context = contextFor(request)
    const target = context && newWindow(READER_URL)
    if (!context || !target) return
    ownWindow = { target, context }
    target.focus()
  }

  function finishDetach(vista: ReaderCamera | null, guids: string[]): void {
    if (!detaching) return
    const { target, context, timer } = detaching
    detaching = null
    window.clearTimeout(timer)
    ownWindow = { target, context: { ...context, vista, guids, noteCode: null, showNotes: false } }
    target.location.href = READER_URL
    target.focus()
    close()
  }

  /** Moves what the dialog shows to a window of its own, at the same view. */
  function detach(): void {
    const context = inFrame.value
    const target = context && newWindow('')
    if (!context || !target) return
    const timer = window.setTimeout(() => finishDetach(null, []), READER_VIEW_WAIT_MS)
    detaching = { target, context, timer }
    if (frame.value) send(frame.value, { tipo: 'vista?' })
  }

  function sendNotes({ target, context }: ReaderWindow): void {
    const bundle = bundleOf(context)
    if (!bundle || target.closed) return
    const viewer = source.viewer()
    send(target, {
      tipo: 'notas',
      nota: buildReaderPermission(bundle, viewer, context),
      notas: buildReaderNotes(bundle, viewer, context),
    })
  }

  async function answer(
    reader: ReaderWindow,
    message: Extract<ReaderMessage, { tipo: 'criar-nota' | 'acao-nota' }>,
  ): Promise<void> {
    const bundle = bundleOf(reader.context)
    let result = { ok: false, mensagem: 'O projeto não está mais aberto no portal.' }
    if (bundle) {
      result =
        message.tipo === 'criar-nota'
          ? await createReaderNote(bundle, source.viewer(), reader.context, message)
          : await actOnReaderNote(bundle, reader.context, message)
    }
    send(reader.target, { tipo: 'resposta', pedido: message.pedido, ...result })
    // Also after a refusal: the note may have changed under the person.
    await source.reload()
  }

  function readerAt(origin: MessageEventSource | null): ReaderWindow | null {
    if (frame.value && inFrame.value && origin === frame.value) {
      return { target: frame.value, context: inFrame.value }
    }
    return ownWindow && origin === ownWindow.target ? ownWindow : null
  }

  function greet(reader: ReaderWindow, isFrame: boolean): void {
    const bundle = bundleOf(reader.context)
    if (!bundle) return
    const viewer = source.viewer()
    const name = source.userName()
    const opening = buildReaderOpening(bundle, viewer, reader.context, name, !isFrame)
    send(reader.target, { tipo: 'abrir', ...opening })
  }

  /** Only the frame over the portal can close itself or move to its own window. */
  function fromFrame(message: ReaderMessage): void {
    if (message.tipo === 'fechar') close()
    else if (message.tipo === 'janela-propria') finishDetach(message.vista, message.guids)
  }

  function handle(reader: ReaderWindow, message: ReaderMessage): void {
    const isFrame = reader.target === frame.value
    if (message.tipo === 'pronto') greet(reader, isFrame)
    else if (message.tipo === 'atualizar') sendNotes(reader)
    else if (message.tipo === 'criar-nota' || message.tipo === 'acao-nota') {
      void answer(reader, message)
    } else if (isFrame) fromFrame(message)
  }

  useEventListener(window, 'message', (event: MessageEvent) => {
    if (event.origin !== window.location.origin) return
    const reader = readerAt(event.source)
    const message = reader && parseReaderMessage(event.data)
    if (reader && message) handle(reader, message)
  })

  // Whatever changes the project also reaches the open readers.
  watch(source.bundle, () => {
    if (frame.value && inFrame.value) sendNotes({ target: frame.value, context: inFrame.value })
    if (ownWindow) sendNotes(ownWindow)
  })

  const dialog = computed(() => {
    const context = inFrame.value
    const bundle = context && bundleOf(context)
    if (!context || !bundle) return null
    return {
      title: `Leitor IFC — ${bundle.project.id} ${bundle.project.worksite}`,
      subtitle: describeRevision(context),
    }
  })

  return {
    dialog,
    open,
    openWindow,
    close,
    detach,
    attachFrame: (target: Window | null) => {
      frame.value = target
    },
  }
}
