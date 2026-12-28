<script setup lang="ts">
import ChoiceChips from '@components/request/ChoiceChips.component.vue'
import NumberStepper from '@components/request/NumberStepper.component.vue'
import QuestionLabel from '@components/request/QuestionLabel.component.vue'
import { Input } from '@components/ui/input'
import {
  BEDROOM_OPTIONS,
  INSTALLATION_OPTIONS,
  PARKING,
  PARKING_OPTIONS,
  STANDARD_OPTIONS,
  type WorkKind,
} from '@constants/request.constants'
import type { RequestAnswers } from '@typings/request.types'
import { computed } from 'vue'

const props = defineProps<{
  answers: RequestAnswers
  kind: WorkKind | undefined
  items: readonly string[]
}>()
const emit = defineEmits<{ change: [patch: Partial<RequestAnswers>] }>()

const asOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))
const itemOptions = computed(() => asOptions(props.items))
const bedroomValues = BEDROOM_OPTIONS.map((item) => item.value)
const inBasement = computed(() => props.answers.parking === PARKING.basement)

/** Kept in the order they are offered, so the summary reads the same whatever was clicked first. */
function toggled(offered: readonly string[], list: string[], value: string): string[] {
  return offered.filter((item) => list.includes(item) !== (item === value))
}

function typeUnits(value: string | number): void {
  emit('change', { units: Number(String(value).replace(/\D/g, '')) || null })
}
</script>

<template>
  <QuestionLabel id="req-parking" text="Vai ter estacionamento?" />
  <ChoiceChips
    :options="asOptions(PARKING_OPTIONS)"
    :selected="[answers.parking]"
    labelledby="req-parking"
    @pick="emit('change', { parking: $event })"
  />

  <template v-if="inBasement">
    <QuestionLabel id="req-basements" text="Quantos subsolos?" />
    <NumberStepper
      :model-value="answers.basements"
      :min="1"
      :max="9"
      labelledby="req-basements"
      @update:model-value="emit('change', { basements: $event })"
    />
  </template>

  <QuestionLabel
    id="req-floors"
    text="Quantos pavimentos?"
    :hint="inBasement ? 'contando o térreo, sem os subsolos' : 'contando o térreo'"
  />
  <NumberStepper
    :model-value="answers.floors"
    :min="1"
    :max="99"
    labelledby="req-floors"
    @update:model-value="emit('change', { floors: $event })"
  />

  <template v-if="kind?.units">
    <QuestionLabel for="req-units" :text="kind.units.question" hint="opcional" />
    <Input
      id="req-units"
      class="max-w-40"
      inputmode="numeric"
      maxlength="4"
      :placeholder="`Ex.: ${kind.units.example}`"
      :model-value="answers.units ?? ''"
      @update:model-value="typeUnits"
    />
  </template>

  <template v-if="kind?.hasBedrooms">
    <QuestionLabel
      id="req-bedrooms"
      text="Quantos dormitórios por unidade?"
      hint="marque todas as tipologias previstas"
    />
    <ChoiceChips
      :options="BEDROOM_OPTIONS"
      :selected="answers.bedrooms"
      labelledby="req-bedrooms"
      @pick="emit('change', { bedrooms: toggled(bedroomValues, answers.bedrooms, $event) })"
    />
  </template>

  <QuestionLabel id="req-standard" text="Padrão de acabamento" hint="opcional" />
  <ChoiceChips
    :options="asOptions(STANDARD_OPTIONS)"
    :selected="[answers.standard]"
    labelledby="req-standard"
    @pick="emit('change', { standard: $event })"
  />

  <QuestionLabel
    id="req-items"
    text="O que mais vai ter?"
    hint="marque o que já estiver nos planos"
  />
  <ChoiceChips
    :options="itemOptions"
    :selected="answers.items"
    labelledby="req-items"
    @pick="emit('change', { items: toggled(items, answers.items, $event) })"
  />

  <QuestionLabel id="req-installations" text="Instalações especiais" hint="opcional" />
  <ChoiceChips
    :options="asOptions(INSTALLATION_OPTIONS)"
    :selected="answers.installations"
    labelledby="req-installations"
    @pick="
      emit('change', {
        installations: toggled(INSTALLATION_OPTIONS, answers.installations, $event),
      })
    "
  />
</template>
