<script setup lang="ts">
import AreaInput from '@components/request/AreaInput.component.vue'
import ChoiceChips from '@components/request/ChoiceChips.component.vue'
import ChoiceTiles from '@components/request/ChoiceTiles.component.vue'
import QuestionLabel from '@components/request/QuestionLabel.component.vue'
import { Label } from '@components/ui/label'
import {
  BUILDING_KINDS,
  BUILDING_PLANS,
  EXISTING_BUILDING_OPTIONS,
} from '@constants/request.constants'
import type { RequestAnswers } from '@typings/request.types'

defineProps<{ answers: RequestAnswers; hasLand: boolean }>()
const emit = defineEmits<{ change: [patch: Partial<RequestAnswers>] }>()

const planOptions = BUILDING_PLANS.map(({ value }) => ({ value, label: value }))

function pickExisting(value: string): void {
  const chosen = EXISTING_BUILDING_OPTIONS.find((item) => item.value === value)
  if (chosen) emit('change', { existingBuilding: chosen.value })
}
</script>

<template>
  <template v-if="answers.landOwnership === 'search'">
    <QuestionLabel id="req-range" text="Tamanho do terreno que vocês procuram" />
    <fieldset
      aria-labelledby="req-range"
      class="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2"
    >
      <div class="flex items-center gap-2.5">
        <Label for="req-area-min" class="min-w-6 body-sm">De</Label>
        <AreaInput
          id="req-area-min"
          placeholder="mínimo"
          :model-value="answers.landAreaMinM2"
          @update:model-value="emit('change', { landAreaMinM2: $event })"
        />
      </div>
      <div class="flex items-center gap-2.5">
        <Label for="req-area-max" class="min-w-6 body-sm">até</Label>
        <AreaInput
          id="req-area-max"
          placeholder="máximo"
          :model-value="answers.landAreaMaxM2"
          @update:model-value="emit('change', { landAreaMaxM2: $event })"
        />
      </div>
    </fieldset>
  </template>
  <template v-else>
    <QuestionLabel for="req-area" text="Área do terreno" />
    <AreaInput
      id="req-area"
      placeholder="Ex.: 1.200"
      :model-value="answers.landAreaM2"
      @update:model-value="emit('change', { landAreaM2: $event })"
    />
    <p class="body-xs text-muted-foreground">
      Está na escritura, no carnê do IPTU ou na planta do loteamento.
    </p>
  </template>

  <template v-if="hasLand">
    <QuestionLabel id="req-existing" text="Já existe alguma edificação no terreno?" />
    <ChoiceChips
      :options="EXISTING_BUILDING_OPTIONS"
      :selected="[answers.existingBuilding]"
      labelledby="req-existing"
      @pick="pickExisting"
    />
    <template v-if="answers.existingBuilding === 'yes'">
      <QuestionLabel id="req-building" text="Que tipo de edificação?" />
      <ChoiceTiles
        :options="BUILDING_KINDS"
        :selected="answers.buildingKind"
        labelledby="req-building"
        @pick="emit('change', { buildingKind: $event })"
      />
      <QuestionLabel id="req-plan" text="E o que pretendem fazer com ela?" hint="opcional" />
      <ChoiceChips
        :options="planOptions"
        :selected="[answers.buildingPlan]"
        labelledby="req-plan"
        @pick="emit('change', { buildingPlan: $event })"
      />
    </template>
  </template>
</template>
