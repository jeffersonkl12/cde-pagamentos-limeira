<script setup lang="ts">
import ChoiceChips from '@components/request/ChoiceChips.component.vue'
import QuestionLabel from '@components/request/QuestionLabel.component.vue'
import type { Discipline } from '@constants/phase.constants'
import { DISCIPLINE_CHOICES, GOAL_OPTIONS } from '@constants/request.constants'
import type { RequestAnswers } from '@typings/request.types'

const props = defineProps<{ answers: RequestAnswers; disciplines: Discipline[] }>()
const emit = defineEmits<{
  change: [patch: Partial<RequestAnswers>]
  disciplines: [chosen: Discipline[]]
}>()

const goalOptions = GOAL_OPTIONS.map((value) => ({ value, label: value }))

/** Kept in the order they are offered, whatever the order of the clicks. */
function toggle(value: string): void {
  const chosen = DISCIPLINE_CHOICES.map((item) => item.value).filter(
    (item) => props.disciplines.includes(item) !== (item === value),
  )
  emit('disciplines', chosen)
}
</script>

<template>
  <QuestionLabel
    id="req-disciplines"
    text="Disciplinas"
    hint="marque o que a Limeira vai projetar"
  />
  <ChoiceChips
    :options="DISCIPLINE_CHOICES"
    :selected="disciplines"
    labelledby="req-disciplines"
    @pick="toggle"
  />
  <QuestionLabel id="req-goal" text="Qual o objetivo agora?" />
  <ChoiceChips
    :options="goalOptions"
    :selected="[answers.goal]"
    labelledby="req-goal"
    @pick="emit('change', { goal: $event })"
  />
</template>
