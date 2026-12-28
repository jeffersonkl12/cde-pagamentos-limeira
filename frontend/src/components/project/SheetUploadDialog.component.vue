<script setup lang="ts">
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { TypographyText } from '@components/ui/typography'
import type { SheetUpload } from '@typings/project-view.types'
import { ref, watch } from 'vue'

defineProps<{
  title: string
  upload: SheetUpload | null
  pending: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [files: File[]] }>()

const files = ref<File[]>([])

watch(open, (isOpen) => {
  if (isOpen) files.value = []
})

function pick(event: Event): void {
  const input = event.target
  files.value = input instanceof HTMLInputElement ? [...(input.files ?? [])] : []
}
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="title"
    description="O conjunto sobe para análise do cliente (S3): ele comenta as pranchas e aprova o Projeto executivo inteiro, o que fica liberado quando todas as disciplinas tiverem pranchas."
    confirm-label="Compartilhar com o cliente"
    :pending="pending"
    :error="error"
    :disabled="files.length === 0"
    @confirm="emit('confirm', files)"
  >
    <FieldGroup>
      <Field>
        <FieldLabel for="sheet-input">Pranchas em PDF, uma folha por arquivo</FieldLabel>
        <Input id="sheet-input" type="file" accept=".pdf" multiple @change="pick" />
        <FieldDescription v-if="upload" class="break-all">
          Nome de cada arquivo: {{ upload.example }}
        </FieldDescription>
      </Field>
    </FieldGroup>
    <TypographyText v-if="upload?.markedNotes.length" size="sm" tone="muted">
      Comentários desta disciplina que passam a atendidos na {{ upload.revision }}:
      {{ upload.markedNotes.join(', ') }}.
    </TypographyText>
  </ConfirmDialog>
</template>
