/**
 * Draws the picture of a revision that has none: the reader opens the model out of sight,
 * sends the image back and the portal keeps it with the revision.
 */
import { PHONE_QUERY, THUMBNAIL_TIMEOUT_MS } from '@constants/reader.constants'
import { saveModelThumbnail } from '@services/project-upload.service'
import { buildReaderOpening, parseReaderMessage } from '@services/reader.service'
import type { ModelViewer, ProjectBundle, ProjectViewer } from '@typings/project-view.types'
import type { ReaderContext } from '@typings/reader.types'
import { useEventListener, useMediaQuery, useTimeoutFn } from '@vueuse/core'
import { computed, shallowRef, watch } from 'vue'

interface ThumbnailSource {
  bundle: () => ProjectBundle | null
  viewer: () => ProjectViewer
  model: () => ModelViewer | null
  /** A reader is already on screen: two models at once are too much memory. */
  isPaused: () => boolean
  reload: () => Promise<void>
}

export function useModelThumbnail(source: ThumbnailSource) {
  const isPhone = useMediaQuery(PHONE_QUERY)
  const job = shallowRef<ReaderContext | null>(null)
  const frame = shallowRef<Window | null>(null)
  // Each revision is tried once per visit, so a model that fails does not loop.
  const tried = new Set<string>()

  const giveUp = useTimeoutFn(
    () => {
      job.value = null
    },
    THUMBNAIL_TIMEOUT_MS,
    { immediate: false },
  )

  const keyOf = (context: ReaderContext) =>
    `${context.projectId}|${context.phase}|${context.revision}`

  function start(): void {
    const bundle = source.bundle()
    const model = source.model()
    if (job.value || isPhone.value || source.isPaused() || !bundle || !model?.needsThumbnail) return
    const context: ReaderContext = {
      projectId: bundle.project.id,
      phase: model.phase,
      revision: model.revision,
      noteCode: null,
      showNotes: false,
      vista: null,
      guids: [],
    }
    if (tried.has(keyOf(context))) return
    tried.add(keyOf(context))
    job.value = context
    giveUp.start()
  }

  watch(
    () => source.isPaused(),
    (isPaused) => {
      if (!isPaused || !job.value) return
      tried.delete(keyOf(job.value))
      job.value = null
    },
  )
  watch([source.model, source.isPaused, job], start, { immediate: true })

  async function keep(context: ReaderContext, image: string | null): Promise<void> {
    try {
      if (!image) return
      await saveModelThumbnail(context.projectId, context.phase, context.revision, image)
      await source.reload()
    } catch {
      // Without a picture the card says so; the next visit tries again.
    } finally {
      giveUp.stop()
      job.value = null
    }
  }

  useEventListener(window, 'message', (event: MessageEvent) => {
    const context = job.value
    const target = frame.value
    if (!context || !target || event.source !== target) return
    if (event.origin !== window.location.origin) return
    const message = parseReaderMessage(event.data)
    const bundle = source.bundle()
    if (message?.tipo === 'pronto' && bundle?.project.id === context.projectId) {
      const opening = buildReaderOpening(bundle, source.viewer(), context, '', false)
      const work = { ...opening, notas: [], tarefa: { miniatura: true } }
      target.postMessage({ ...work, cde: 'leitor', tipo: 'abrir' }, window.location.origin)
    } else if (message?.tipo === 'tarefa-feita') void keep(context, message.miniatura)
  })

  return {
    isDrawing: computed(() => job.value !== null),
    attachFrame: (target: Window | null) => {
      frame.value = target
    },
  }
}
