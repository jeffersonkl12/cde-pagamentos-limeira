<script setup lang="ts">
import ChoiceChips from '@components/request/ChoiceChips.component.vue'
import QuestionLabel from '@components/request/QuestionLabel.component.vue'
import { Button } from '@components/ui/button'
import { FieldError } from '@components/ui/field'
import { Textarea } from '@components/ui/textarea'
import { TIMING_OPTIONS } from '@constants/request.constants'
import { UploadIcon, XIcon } from '@lucide/vue'
import type { RequestAnswers } from '@typings/request.types'

defineProps<{ answers: RequestAnswers; fileNames: readonly string[]; fileProblem: string }>()
const emit = defineEmits<{
  change: [patch: Partial<RequestAnswers>]
  attach: []
  remove: [name: string]
}>()

const timingOptions = TIMING_OPTIONS.map((value) => ({ value, label: value }))
</script>

<template>
  <QuestionLabel id="req-timing" text="Quando precisam começar?" hint="opcional" />
  <ChoiceChips
    :options="timingOptions"
    :selected="[answers.timing]"
    labelledby="req-timing"
    @pick="emit('change', { timing: $event })"
  />
  <QuestionLabel
    text="Arquivos que ajudam a orçar"
    hint="opcional · escopo de demanda, estudo, topografia, programa de necessidades"
  />
  <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
    <Button type="button" variant="outline" size="sm" @click="emit('attach')">
      <UploadIcon />
      Anexar arquivos
    </Button>
    <ul v-if="fileNames.length > 0" class="flex min-w-0 flex-wrap gap-1.5">
      <li
        v-for="name in fileNames"
        :key="name"
        class="flex max-w-full items-center gap-1 rounded-full border py-0.5 pr-1 pl-2.5"
      >
        <span class="truncate body-xs">{{ name }}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          :aria-label="`Tirar ${name}`"
          @click="emit('remove', name)"
        >
          <XIcon />
        </Button>
      </li>
    </ul>
  </div>
  <FieldError :errors="[fileProblem]" />
  <QuestionLabel for="req-notes" text="Quer contar mais alguma coisa?" hint="opcional" />
  <Textarea
    id="req-notes"
    rows="3"
    class="min-h-22"
    placeholder="Ex.: o que inspira o projeto, público-alvo, o que for importante"
    :model-value="answers.notes"
    @update:model-value="emit('change', { notes: String($event) })"
  />
</template>
