<script setup lang="ts">
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@components/ui/select'
import { Textarea } from '@components/ui/textarea'
import { APPROVABLE_PHASES, PHASE_INFO, type Phase } from '@constants/phase.constants'
import { NOTE_KIND, NOTE_KIND_LABEL, type NoteKind } from '@constants/status.constants'
import type { NoteInput } from '@typings/note.types'
import { computed, ref, watch } from 'vue'

const props = defineProps<{ pending: boolean; error: string | null; defaultPhase: Phase }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ submit: [input: NoteInput] }>()

const kind = ref<NoteKind>(NOTE_KIND.comment)
const phase = ref<Phase>(props.defaultPhase)
const title = ref('')
const body = ref('')

const canSend = computed(() => title.value.trim().length > 0 && body.value.trim().length > 0)
const kindOptions = Object.entries(NOTE_KIND_LABEL) as [NoteKind, string][]

watch(open, (isOpen) => {
  if (!isOpen) return
  kind.value = NOTE_KIND.comment
  phase.value = props.defaultPhase
  title.value = ''
  body.value = ''
})

function submit(): void {
  emit('submit', { kind: kind.value, phase: phase.value, title: title.value, body: body.value })
}
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    title="Nova nota"
    description="Escreva uma dúvida, um comentário ou um problema que você viu. A Limeira responde no prazo combinado."
    confirm-label="Enviar nota"
    :pending="pending"
    :error="error"
    :disabled="!canSend"
    @confirm="submit"
  >
    <FieldGroup>
      <div class="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel>O que é?</FieldLabel>
          <Select v-model="kind">
            <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="[ value, label ] in kindOptions" :key="value" :value="value">{{
                label
              }}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel>Sobre qual etapa?</FieldLabel>
          <Select v-model="phase">
            <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="item in APPROVABLE_PHASES" :key="item" :value="item">{{
                PHASE_INFO[item].title
              }}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field>
        <FieldLabel for="note-title">Resumo</FieldLabel>
        <Input id="note-title" v-model="title" placeholder="Ex.: Varanda avançando sobre o recuo" />
      </Field>
      <Field>
        <FieldLabel for="note-body">Detalhes</FieldLabel>
        <Textarea
          id="note-body"
          v-model="body"
          rows="4"
          placeholder="Explique com suas palavras o que você viu."
        />
        <FieldDescription>Se puder, diga em qual ambiente ou prancha está.</FieldDescription>
      </Field>
    </FieldGroup>
  </ConfirmDialog>
</template>
