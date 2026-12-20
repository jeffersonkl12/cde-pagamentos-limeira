<script setup lang="ts">
import { TypographyText } from '@components/ui/typography'
import { DISCIPLINE_LABEL, type Discipline } from '@constants/phase.constants'
import { formatArea } from '@utils/format.utils'
import { computed } from 'vue'

const props = defineProps<{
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
  disciplines: Discipline[]
  timing: string
  notes: string
  files: string[]
}>()

const rows = computed(() => [
  { label: 'Obra', value: `${props.name} (${props.kind})` },
  {
    label: 'Porte',
    value: `${props.floors} ${props.floors === 1 ? 'pavimento' : 'pavimentos'} · garagem: ${props.parking} · padrão ${props.standard}`,
  },
  {
    label: 'Lazer',
    value: props.items.length > 0 ? props.items.join(', ') : 'Nenhum item escolhido',
  },
  {
    label: 'Instalações',
    value: props.installations.length > 0 ? props.installations.join(', ') : 'Nenhuma escolhida',
  },
  {
    label: 'Terreno',
    value: `${props.landOwnership === 'own' ? 'Já tenho o terreno' : 'Ainda estou procurando'} · ${props.address}${props.landAreaM2 ? ` · ${formatArea(props.landAreaM2)}` : ''}`,
  },
  {
    label: 'Construção existente',
    value:
      props.existingBuilding === 'yes'
        ? `Sim · demolição ${props.demolition.toLowerCase()}`
        : 'Não',
  },
  { label: 'Projetos', value: props.disciplines.map((item) => DISCIPLINE_LABEL[item]).join(', ') },
  { label: 'Início', value: props.timing },
  { label: 'Observações', value: props.notes || 'Nenhuma' },
  { label: 'Anexos', value: props.files.length > 0 ? props.files.join(', ') : 'Nenhum' },
])
</script>

<template>
  <dl class="flex flex-col divide-y rounded-lg border">
    <div v-for="row in rows" :key="row.label" class="grid gap-1 p-3 sm:grid-cols-[11rem_1fr]">
      <dt>
        <TypographyText as="span" size="sm" tone="muted" class="font-semibold">{{
          row.label
        }}</TypographyText>
      </dt>
      <dd><TypographyText as="span" size="sm">{{ row.value }}</TypographyText></dd>
    </div>
  </dl>
</template>
