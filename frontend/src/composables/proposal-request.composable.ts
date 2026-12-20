import { useAction } from '@composables/action.composable'
import { DISCIPLINE, type Discipline } from '@constants/phase.constants'
import { REQUEST_STEPS } from '@constants/request.constants'
import { createProposalRequest } from '@services/proposal.service'
import { useFileDialog } from '@vueuse/core'
import { useForm } from 'vee-validate'
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

export interface RequestValues {
  name: string
  kind: string
  parking: string
  floors: number
  standard: string
  items: string[]
  installations: string[]
  landOwnership: 'own' | 'search'
  address: string
  landAreaM2: number | null
  existingBuilding: 'yes' | 'no'
  demolition: string
  timing: string
  notes: string
  files: string[]
  disciplines: Discipline[]
}

type StepFields = (keyof RequestValues)[]

const STEP_FIELDS: StepFields[] = [
  ['name', 'kind', 'parking', 'floors', 'standard'],
  ['address', 'landAreaM2'],
  ['disciplines'],
  ['timing'],
  [],
]

const isFilled = (value: unknown): boolean => typeof value === 'string' && value.trim().length > 0

/** The step-by-step form to ask for a proposal. Each step is checked before the next one opens. */
export function useProposalRequest() {
  const router = useRouter()
  const stepIndex = ref(0)

  const { defineField, errors, validateField, values } = useForm<RequestValues>({
    initialValues: {
      name: '',
      kind: '',
      parking: '',
      floors: 1,
      standard: '',
      items: [],
      installations: [],
      landOwnership: 'own',
      address: '',
      landAreaM2: null,
      existingBuilding: 'no',
      demolition: 'Não se aplica',
      timing: '',
      notes: '',
      files: [],
      disciplines: [DISCIPLINE.ARQ],
    },
    validationSchema: {
      name: (value: unknown) => isFilled(value) || 'Dê um nome para a obra.',
      kind: (value: unknown) => isFilled(value) || 'Escolha o tipo de obra.',
      parking: (value: unknown) => isFilled(value) || 'Escolha uma opção.',
      floors: (value: unknown) =>
        (typeof value === 'number' && Number.isInteger(value) && value >= 1) ||
        'Informe quantos pavimentos (1 ou mais).',
      standard: (value: unknown) => isFilled(value) || 'Escolha o padrão do acabamento.',
      address: (value: unknown) => isFilled(value) || 'Informe o endereço ou a região do terreno.',
      landAreaM2: (value: unknown) =>
        value === null ||
        (typeof value === 'number' && value > 0) ||
        'A área precisa ser maior que zero.',
      disciplines: (value: unknown) =>
        (Array.isArray(value) && value.length > 0) || 'Escolha pelo menos um projeto.',
      timing: (value: unknown) => isFilled(value) || 'Diga quando pretende começar.',
    },
  })

  const [name] = defineField('name')
  const [kind] = defineField('kind')
  const [parking] = defineField('parking')
  const [floors] = defineField('floors')
  const [standard] = defineField('standard')
  const [items] = defineField('items')
  const [installations] = defineField('installations')
  const [landOwnership] = defineField('landOwnership')
  const [address] = defineField('address')
  const [landAreaM2] = defineField('landAreaM2')
  const [existingBuilding] = defineField('existingBuilding')
  const [demolition] = defineField('demolition')
  const [timing] = defineField('timing')
  const [notes] = defineField('notes')
  const [files] = defineField('files')
  const [disciplines] = defineField('disciplines')

  const form = reactive({
    name,
    kind,
    parking,
    floors,
    standard,
    items,
    installations,
    landOwnership,
    address,
    landAreaM2,
    existingBuilding,
    demolition,
    timing,
    notes,
    files,
    disciplines,
  })

  const {
    files: pickedFiles,
    open: openFilePicker,
    reset: resetPicker,
  } = useFileDialog({ multiple: true })
  watch(pickedFiles, (list) => {
    if (!list) return
    const names = Array.from(list, (file) => file.name)
    files.value = [...files.value, ...names.filter((item) => !files.value.includes(item))]
    resetPicker()
  })

  function removeFile(fileName: string): void {
    files.value = files.value.filter((item) => item !== fileName)
  }

  /** Toggles a value in a list field (the checkbox groups). */
  function toggle(list: string[], value: string, on: boolean): string[] {
    return on ? [...list, value] : list.filter((item) => item !== value)
  }

  const isLastStep = computed(() => stepIndex.value === REQUEST_STEPS.length - 1)

  async function next(): Promise<void> {
    const fields = STEP_FIELDS[stepIndex.value] ?? []
    const results = await Promise.all(fields.map((field) => validateField(field)))
    if (results.every((result) => result.valid)) stepIndex.value += 1
  }

  function back(): void {
    if (stepIndex.value > 0) stepIndex.value -= 1
  }

  function goTo(index: number): void {
    if (index < stepIndex.value) stepIndex.value = index
  }

  const submitRequest = useAction(
    async () => {
      const { disciplines: chosen, ...answers } = values
      await createProposalRequest({ answers, disciplines: chosen })
      await router.push('/propostas')
    },
    { success: 'Pedido enviado! A Limeira responde em breve.', toastError: false },
  )

  return {
    form,
    errors,
    values,
    stepIndex,
    isLastStep,
    next,
    back,
    goTo,
    toggle,
    openFilePicker,
    removeFile,
    submit: submitRequest.run,
    isPending: submitRequest.isPending,
    errorMessage: submitRequest.errorMessage,
  }
}
