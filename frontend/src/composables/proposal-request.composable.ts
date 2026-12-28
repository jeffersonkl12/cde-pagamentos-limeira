import { useAction } from '@composables/action.composable'
import { useCurrentUser } from '@composables/current-user.composable'
import { useRequestDraft } from '@composables/request-draft.composable'
import type { Discipline } from '@constants/phase.constants'
import {
  PARKING,
  REQUEST_FILE_EXTENSIONS,
  REQUEST_STEPS,
  SEARCH_LAND_STEP,
} from '@constants/request.constants'
import {
  createProposalRequest,
  fetchKnownPlaces,
  fetchRules,
} from '@services/proposal-view.service'
import {
  applicableAnswers,
  hasLand,
  mapsHref,
  offeredItems,
  requestName,
  requestSentence,
  stepProblem,
  summaryRows,
  workKind,
} from '@services/request-answers.service'
import { addRequestFiles } from '@services/request-files.service'
import { useRequestDraftStore } from '@stores/request-draft.store'
import type { RequestAnswers } from '@typings/request.types'
import { formatDate } from '@utils/date.utils'
import { useAsyncState, useFileDialog } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

/** The step-by-step request for a proposal. A step opens once the one before it is answered. */
export function useProposalRequest() {
  const router = useRouter()
  const { me } = useCurrentUser()
  useRequestDraft()
  const draft = useRequestDraftStore()
  // A request already sent is over: coming back starts another.
  if (draft.sent) draft.reset()
  draft.isStarted = true

  const { state: rules } = useAsyncState(fetchRules, null)
  const { state: places } = useAsyncState(fetchKnownPlaces, [])
  const problem = ref('')
  const fileProblem = ref('')

  const answers = computed(() => draft.answers)
  const applicable = computed(() => applicableAnswers(draft.answers))
  const stepIndex = computed(() => draft.step)
  const isLastStep = computed(() => draft.step === REQUEST_STEPS.length - 1)
  const step = computed(() => {
    const current = REQUEST_STEPS[draft.step] ?? REQUEST_STEPS[0]
    const searching = draft.answers.landOwnership === 'search'
    return current.key === 'land' && searching ? { ...current, ...SEARCH_LAND_STEP } : current
  })
  const missing = computed(() => stepProblem(step.value.key, draft.answers, draft.disciplines))

  const fileNames = computed(() => draft.files.map((file) => file.name))
  const rows = computed(() => summaryRows(applicable.value, draft.disciplines, draft.files.length))
  const answered = computed(() => rows.value.filter((row) => row.value))
  const reviewRows = computed(() => {
    const notes = applicable.value.notes
    return notes
      ? [...answered.value, { step: 5, label: 'Observações', value: notes }]
      : answered.value
  })
  const sender = computed(() =>
    [me.value?.name, me.value?.client?.tradeName].filter(Boolean).join(' · '),
  )

  function update(patch: Partial<RequestAnswers>): void {
    const next = { ...draft.answers, ...patch }
    if (patch.parking === PARKING.basement) next.basements ??= 1
    draft.answers = next
    problem.value = ''
  }

  function setDisciplines(chosen: Discipline[]): void {
    draft.disciplines = chosen
    problem.value = ''
  }

  /** Going back is always allowed; going forward needs the current step answered. */
  function goTo(index: number): void {
    if (index < 0 || index >= REQUEST_STEPS.length) return
    if (index > draft.step && missing.value) {
      problem.value = missing.value
      return
    }
    problem.value = ''
    draft.step = index
  }

  const {
    files: pickedFiles,
    open: openFilePicker,
    reset: resetPicker,
  } = useFileDialog({
    multiple: true,
    accept: REQUEST_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(','),
  })
  watch(pickedFiles, (list) => {
    if (!list) return
    const limit = rules.value?.requestAttachmentLimit ?? null
    const selection = addRequestFiles(draft.files, Array.from(list), limit)
    draft.files = selection.files
    fileProblem.value = selection.problem
    resetPicker()
  })

  function removeFile(fileName: string): void {
    draft.files = draft.files.filter((file) => file.name !== fileName)
    fileProblem.value = ''
  }

  function searchMap(): void {
    const query = encodeURIComponent(draft.answers.address || 'Rio de Janeiro, RJ')
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank', 'noopener')
  }

  const submitRequest = useAction(
    async () => {
      const { files: _legacy, ...body } = applicable.value
      const request = await createProposalRequest(draft.disciplines, body, draft.files)
      draft.sent = {
        name: requestName(applicable.value),
        sentAt: request.createdAt,
        sentBy: me.value?.name ?? '',
        dueOn: request.responseDueOn,
      }
      draft.files = []
    },
    { toastError: false },
  )

  const sent = computed(() =>
    draft.sent
      ? {
          ...draft.sent,
          sentOn: formatDate(draft.sent.sentAt),
          dueOn: formatDate(draft.sent.dueOn),
        }
      : null,
  )

  /** The draft stays for later; a request already sent does not. */
  async function leave(): Promise<void> {
    if (draft.sent) draft.reset()
    await router.push({ name: 'proposals' })
  }

  return {
    answers,
    disciplines: computed(() => draft.disciplines),
    originId: computed(() => draft.origin?.id ?? null),
    step,
    stepIndex,
    isLastStep,
    canContinue: computed(() => !missing.value),
    problem,
    update,
    setDisciplines,
    goTo,
    kind: computed(() => workKind(draft.answers)),
    items: computed(() => offeredItems(draft.answers)),
    hasLand: computed(() => hasLand(draft.answers)),
    places,
    searchMap,
    fileNames,
    fileProblem,
    openFilePicker,
    removeFile,
    rows,
    reviewRows,
    sentence: computed(() => requestSentence(applicable.value, draft.disciplines)),
    mapsHref: computed(() => mapsHref(applicable.value.mapsLink)),
    sender,
    sent,
    leave,
    submit: submitRequest.run,
    isPending: submitRequest.isPending,
    errorMessage: submitRequest.errorMessage,
  }
}
