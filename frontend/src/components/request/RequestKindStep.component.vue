<script setup lang="ts">
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import ChoiceTiles from '@components/request/ChoiceTiles.component.vue'
import { Input } from '@components/ui/input'
import { WORK_KINDS } from '@constants/request.constants'
import type { RequestAnswers } from '@typings/request.types'

defineProps<{ answers: RequestAnswers; labelledby: string }>()
const emit = defineEmits<{ change: [patch: Partial<RequestAnswers>] }>()
</script>

<template>
  <ChoiceTiles
    :options="WORK_KINDS"
    :selected="answers.kind"
    :labelledby="labelledby"
    @pick="emit('change', { kind: $event })"
  />
  <QuestionLabel for="req-name" text="Tem um nome, mesmo provisório?" hint="opcional" />
  <Input
    id="req-name"
    class="max-w-130"
    maxlength="80"
    placeholder="Ex.: Residencial Parque das Águas"
    :model-value="answers.name"
    @update:model-value="emit('change', { name: String($event) })"
  />
</template>
