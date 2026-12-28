<script setup lang="ts">
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  title: string
  description: string
  /** A new document needs a name; a new version keeps the one it has. */
  needsName: boolean
  pending: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [name: string, files: File[]] }>()

const name = ref('')
const files = ref<File[]>([])
const canSend = computed(
  () => files.value.length > 0 && (!props.needsName || name.value.trim().length > 0),
)

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = ''
  files.value = []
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
    :description="description"
    confirm-label="Enviar"
    :pending="pending"
    :error="error"
    :disabled="!canSend"
    @confirm="emit('confirm', name.trim(), files)"
  >
    <FieldGroup>
      <Field v-if="needsName">
        <FieldLabel for="file-name">O que é este arquivo?</FieldLabel>
        <Input id="file-name" v-model="name" placeholder="Ex.: Levantamento topográfico" />
      </Field>
      <Field>
        <FieldLabel for="file-input">Arquivos</FieldLabel>
        <Input id="file-input" type="file" multiple @change="pick" />
        <FieldDescription>Você pode escolher mais de um.</FieldDescription>
      </Field>
    </FieldGroup>
  </ConfirmDialog>
</template>
