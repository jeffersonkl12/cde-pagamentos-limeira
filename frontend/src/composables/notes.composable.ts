import { useAction } from '@composables/action.composable'
import { useCurrentProject } from '@composables/project.composable'
import { useResource } from '@composables/resource.composable'
import { NOTE_STATUS } from '@constants/status.constants'
import { addressNote, closeNote, createNote, fetchNotes, replyToNote } from '@services/note.service'
import { useProjectStore } from '@stores/project.store'
import type { Note, NoteInput } from '@typings/note.types'
import { computed, type Ref, ref } from 'vue'

export const NOTE_VIEW = { mine: 'mine', all: 'all', closed: 'closed' } as const
export type NoteView = (typeof NOTE_VIEW)[keyof typeof NOTE_VIEW]

const noNotes: Note[] = []

/** Creating a note, on its own so a screen that only writes (a sheet comment) does not load the list. */
export function useNoteCreation(projectId: Ref<string>) {
  const { refreshProject } = useCurrentProject()
  return useAction((input: NoteInput) => createNote(projectId.value, input), {
    success: 'Nota enviada.',
    onSuccess: refreshProject,
    toastError: false,
  })
}

/** The notes of a project and the things a person can do with them. */
export function useNotes(projectId: Ref<string>, mySide: Ref<'limeira' | 'client'>) {
  const store = useProjectStore()
  const { refreshProject } = useCurrentProject()
  const {
    data: notes,
    isFirstLoad,
    errorMessage,
    reload,
  } = useResource(() => fetchNotes(projectId.value), noNotes, [projectId, () => store.revision])
  const view = ref<NoteView>(NOTE_VIEW.all)

  const isWaitingOnMe = (note: Note) => note.turn === mySide.value
  const waitingOnMe = computed(() => notes.value.filter(isWaitingOnMe))
  const visible = computed(() => {
    if (view.value === NOTE_VIEW.mine) return waitingOnMe.value
    if (view.value === NOTE_VIEW.closed)
      return notes.value.filter((n) => n.status === NOTE_STATUS.closed)
    return notes.value.filter((n) => n.status !== NOTE_STATUS.closed)
  })

  async function afterChange(): Promise<void> {
    await refreshProject()
  }

  const create = useNoteCreation(projectId)
  const reply = useAction((noteId: string, text: string) => replyToNote(noteId, text), {
    success: 'Resposta enviada.',
    onSuccess: afterChange,
  })
  const address = useAction((noteId: string, text: string) => addressNote(noteId, text), {
    success: 'Nota marcada como atendida.',
    onSuccess: afterChange,
  })
  const close = useAction((noteId: string) => closeNote(noteId), {
    success: 'Nota encerrada.',
    onSuccess: afterChange,
  })

  return {
    notes,
    visible,
    waitingOnMe,
    view,
    isFirstLoad,
    errorMessage,
    reload,
    create,
    reply,
    address,
    close,
  }
}
