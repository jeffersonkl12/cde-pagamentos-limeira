<script setup lang="ts">
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import { Checkbox } from '@components/ui/checkbox'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import type { ReleaseUpload } from '@typings/project-view.types'
import { ref, watch } from 'vue'

defineProps<{
  title: string
  upload: ReleaseUpload | null
  pending: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [files: File[]] }>()

const files = ref<File[]>([])
const isDeclared = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  files.value = []
  isDeclared.value = false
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
    :description="
      upload
        ? `O cliente aprovou o Projeto executivo: as pranchas sobem publicadas para a obra (A2), a partir da ${upload.approved} aprovada. A ${upload.approved} fica no histórico, disponível para download.`
        : ''
    "
    confirm-label="Publicar para a obra"
    :pending="pending"
    :error="error"
    :disabled="files.length === 0 || !isDeclared"
    @confirm="emit('confirm', files)"
  >
    <FieldGroup>
      <Field>
        <FieldLabel for="release-input">Pranchas em PDF, uma folha por arquivo</FieldLabel>
        <Input id="release-input" type="file" accept=".pdf" multiple @change="pick" />
        <FieldDescription v-if="upload" class="break-all">
          Nome de cada arquivo: {{ upload.example }}
        </FieldDescription>
      </Field>
      <Field orientation="horizontal">
        <Checkbox
          id="release-declaration"
          :model-value="isDeclared"
          @update:model-value="isDeclared = $event === true"
        />
        <FieldLabel for="release-declaration">{{ upload?.declaration }}</FieldLabel>
      </Field>
    </FieldGroup>
  </ConfirmDialog>
</template>
