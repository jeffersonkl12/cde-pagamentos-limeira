<script setup lang="ts">
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import type { NewDocument, NewDocumentDraft } from '@typings/project-view.types'
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  title: string
  spec: NewDocument | null
  pending: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [draft: NewDocumentDraft] }>()

const name = ref('')
const category = ref('')
const code = ref('')
const files = ref<File[]>([])
const canSend = computed(
  () => name.value.trim().length > 0 && code.value.trim().length > 0 && files.value.length > 0,
)

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = ''
  category.value = props.spec?.categories[0]?.key ?? ''
  code.value = props.spec?.suggestedCode ?? ''
  files.value = []
})

function pick(event: Event): void {
  const input = event.target
  files.value = input instanceof HTMLInputElement ? [...(input.files ?? [])] : []
}

function send(): void {
  emit('confirm', {
    name: name.value.trim(),
    category: category.value,
    code: code.value.trim().toUpperCase(),
    files: files.value,
  })
}
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="title"
    description="O cliente é avisado assim que você enviar."
    confirm-label="Subir documento"
    :pending="pending"
    :error="error"
    :disabled="!canSend"
    @confirm="send"
  >
    <FieldGroup>
      <Field>
        <FieldLabel for="document-name">Nome do documento</FieldLabel>
        <Input id="document-name" v-model="name" maxlength="140" />
      </Field>
      <Field v-if="spec?.categories.length">
        <FieldLabel for="document-category">Categoria</FieldLabel>
        <NativeSelect id="document-category" v-model="category">
          <NativeSelectOption v-for="item in spec.categories" :key="item.key" :value="item.key">
            {{ item.name }}
          </NativeSelectOption>
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel for="document-code">Código (sem o número do projeto)</FieldLabel>
        <Input id="document-code" v-model="code" maxlength="32" />
      </Field>
      <Field>
        <FieldLabel for="document-files">Arquivos</FieldLabel>
        <Input
          id="document-files"
          type="file"
          accept=".pdf,.docx,.xlsx,.dwg,.ifc,.zip"
          multiple
          @change="pick"
        />
        <FieldDescription>Você pode escolher mais de um.</FieldDescription>
      </Field>
    </FieldGroup>
  </ConfirmDialog>
</template>
