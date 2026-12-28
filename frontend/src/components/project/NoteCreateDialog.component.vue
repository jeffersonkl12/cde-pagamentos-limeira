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
import { NOTE_KIND_LABEL } from '@constants/stage.constants'
import type { NoteDraft } from '@typings/project-view.types'
import { computed, ref, watch } from 'vue'

defineProps<{ heading: string; pending: boolean; error: string | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ submit: [note: NoteDraft] }>()

const kind = ref<NoteDraft['kind']>('comment')
const title = ref('')
const body = ref('')
const canSend = computed(() => title.value.trim().length > 0 && body.value.trim().length > 0)

watch(open, (isOpen) => {
  if (!isOpen) return
  kind.value = 'comment'
  title.value = ''
  body.value = ''
})

function submit(): void {
  emit('submit', { kind: kind.value, title: title.value.trim(), body: body.value.trim() })
}
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="heading"
    description="Escreva uma dúvida, um comentário ou um problema que você viu."
    confirm-label="Enviar"
    :pending="pending"
    :error="error"
    :disabled="!canSend"
    @confirm="submit"
  >
    <FieldGroup>
      <Field>
        <FieldLabel>O que é?</FieldLabel>
        <Select v-model="kind">
          <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem v-for="(label, value) in NOTE_KIND_LABEL" :key="value" :value="value">{{
              label
            }}</SelectItem>
          </SelectContent>
        </Select>
      </Field>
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
        <FieldDescription>Se puder, diga em qual ambiente está.</FieldDescription>
      </Field>
    </FieldGroup>
  </ConfirmDialog>
</template>
