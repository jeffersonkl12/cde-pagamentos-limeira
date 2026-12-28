import { useAction } from '@composables/action.composable'
import {
  createLimeiraDocument,
  publishModel,
  publishPreliminary,
  releaseSheets,
  sendClientDocument,
  sendDocumentVersion,
  sendModelRevision,
  sendSheets,
} from '@services/project-upload.service'
import {
  acknowledgeReplanning,
  addressNote,
  approvePhase,
  cancelProject,
  closeNote,
  conferDocument,
  createNote,
  replyToNote,
  requestAdjustments,
} from '@services/project-view.service'
import type {
  IfcEntry,
  NewDocumentDraft,
  NoteDraft,
  ProjectDialog,
} from '@typings/project-view.types'
import { computed, ref } from 'vue'

interface DialogInput {
  text?: string
  files?: File[]
  note?: NoteDraft
  ifc?: IfcEntry[]
  document?: NewDocumentDraft
}

/** How the dialogs that ask for a text read. */
const TEXT_DIALOGS = {
  approve: {
    label: 'Observações (opcional)',
    description: 'A aprovação fica registrada em seu nome, com data e hora.',
    confirm: 'Aprovar',
    required: false,
    destructive: false,
  },
  adjust: {
    label: 'O que precisa mudar?',
    description: 'A coordenação recebe o pedido e envia uma nova revisão.',
    confirm: 'Enviar pedido',
    required: true,
    destructive: false,
  },
  reply: {
    label: 'Sua resposta',
    description: undefined,
    confirm: 'Responder',
    required: true,
    destructive: false,
  },
  refuse: {
    label: 'O que precisa ser corrigido?',
    description: 'O cliente é avisado e envia uma nova versão.',
    confirm: 'Pedir nova versão',
    required: true,
    destructive: false,
  },
  cancel: {
    label: 'Motivo do cancelamento',
    description: 'O projeto para de vez. Não há como desfazer.',
    confirm: 'Cancelar o projeto',
    required: true,
    destructive: true,
  },
}

/** How the dialogs that only ask for a yes read. */
const CONFIRM_DIALOGS = {
  close: { description: 'A nota sai das pendências.', confirm: 'Encerrar' },
  address: {
    description: 'A nota fica marcada para ser atendida na próxima revisão do modelo.',
    confirm: 'Atender na próxima revisão',
  },
  accept: { description: 'O arquivo passa a valer para o projeto.', confirm: 'Aprovar arquivo' },
  // These two bring their own description, which names what goes out.
  publishModel: { description: '', confirm: 'Publicar' },
  publishPreliminary: { description: '', confirm: 'Publicar' },
}

type Kind = ProjectDialog['kind']
type Performers = {
  [K in Kind]: (
    projectId: string,
    dialog: Extract<ProjectDialog, { kind: K }>,
    input: DialogInput,
  ) => Promise<void>
}

/** What each confirmed dialog writes. */
const PERFORM: Performers = {
  approve: (id, dialog, input) => approvePhase(id, dialog.phase, input.text ?? ''),
  adjust: (id, dialog, input) => requestAdjustments(id, dialog.phase, input.text ?? ''),
  reply: (_id, dialog, input) => replyToNote(dialog.noteId, input.text ?? ''),
  close: (_id, dialog) => closeNote(dialog.noteId),
  address: (_id, dialog) => addressNote(dialog.noteId),
  accept: (id, dialog) => conferDocument(id, dialog.code, null),
  refuse: (id, dialog, input) => conferDocument(id, dialog.code, input.text ?? ''),
  cancel: (id, _dialog, input) => cancelProject(id, input.text ?? ''),
  note: async (id, dialog, { note }) => {
    if (!note) return
    const sheetCode = dialog.sheetCode ?? undefined
    await createNote(id, { ...note, phase: dialog.phase, sheetCode })
  },
  send: async (id, dialog, { text, files }) => {
    if (!files) return
    if (dialog.code) return sendDocumentVersion(id, dialog.code, files)
    return sendClientDocument(id, text ?? '', files)
  },
  ifc: async (id, dialog, { ifc }) => {
    if (ifc) await sendModelRevision(id, dialog.publishing.phase, ifc)
  },
  publishModel: (id, dialog) => publishModel(id, dialog.phase),
  publishPreliminary: (id) => publishPreliminary(id),
  sheets: async (id, dialog, { files }) => {
    if (files) await sendSheets(id, dialog.upload, files)
  },
  release: async (id, dialog, { files }) => {
    if (files) await releaseSheets(id, dialog.upload, files)
  },
  newDocument: async (id, dialog, { document }) => {
    if (document) await createLimeiraDocument(id, dialog.spec.group, document)
  },
}

function perform(projectId: string, dialog: ProjectDialog, input: DialogInput): Promise<void> {
  // The table is keyed by kind, so each entry receives its own shape of dialog.
  const run = PERFORM[dialog.kind] as (
    id: string,
    target: ProjectDialog,
    given: DialogInput,
  ) => Promise<void>
  return run(projectId, dialog, input)
}

/** The writes of the project screen: each one is confirmed in a dialog and then reloads. */
export function useProjectActions(projectId: () => string, reload: () => Promise<void>) {
  const dialog = ref<ProjectDialog | null>(null)

  const action = useAction(
    (target: ProjectDialog, input: DialogInput) => perform(projectId(), target, input),
    { success: 'Pronto. Registrado no projeto.', toastError: false },
  )

  function open(next: ProjectDialog): void {
    action.clearError()
    dialog.value = next
  }

  function close(): void {
    dialog.value = null
  }

  async function confirm(input: DialogInput = {}): Promise<void> {
    if (!dialog.value) return
    const worked = await action.run(dialog.value, input)
    if (worked) close()
    // Also after a failure: the record may have changed under the person (409).
    await reload()
  }

  const textDialog = computed(() => {
    const kind = dialog.value?.kind
    return kind && kind in TEXT_DIALOGS ? TEXT_DIALOGS[kind as keyof typeof TEXT_DIALOGS] : null
  })

  const confirmDialog = computed(() => {
    const current = dialog.value
    if (!current || !(current.kind in CONFIRM_DIALOGS)) return null
    const words = CONFIRM_DIALOGS[current.kind as keyof typeof CONFIRM_DIALOGS]
    return 'description' in current ? { ...words, description: current.description } : words
  })

  const acknowledge = useAction(acknowledgeReplanning, {
    success: 'Ciência registrada.',
    onSuccess: reload,
  })

  return {
    dialog,
    textDialog,
    confirmDialog,
    open,
    close,
    confirm,
    isPending: action.isPending,
    errorMessage: action.errorMessage,
    acknowledge: acknowledge.run,
    isAcknowledging: acknowledge.isPending,
  }
}
