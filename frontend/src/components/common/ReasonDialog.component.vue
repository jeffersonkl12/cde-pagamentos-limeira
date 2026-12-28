<script setup lang="ts">
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import { Field, FieldDescription, FieldLabel } from '@components/ui/field'
import { Textarea } from '@components/ui/textarea'
import { computed, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    title: string
    description?: string
    label: string
    hint?: string
    placeholder?: string
    confirmLabel: string
    pending?: boolean
    destructive?: boolean
    error?: string | null
    /** When false the text may be empty. */
    required?: boolean
    /** A suggested text the person edits before confirming. */
    initialText?: string
  }>(),
  { pending: false, destructive: false, error: null, required: true, initialText: '' },
)

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [text: string] }>()

const text = ref('')
const canConfirm = computed(() => !props.required || text.value.trim().length > 0)

watch(open, (isOpen) => {
  if (isOpen) text.value = props.initialText
})
</script>

<template>
  <ConfirmDialog
    v-model:open="open"
    :title="title"
    :description="description"
    :confirm-label="confirmLabel"
    :pending="pending"
    :destructive="destructive"
    :error="error"
    :disabled="!canConfirm"
    @confirm="emit('confirm', text.trim())"
  >
    <Field>
      <FieldLabel for="reason-text">{{ label }}</FieldLabel>
      <Textarea id="reason-text" v-model="text" rows="4" :placeholder="placeholder" />
      <FieldDescription v-if="hint">{{ hint }}</FieldDescription>
    </Field>
  </ConfirmDialog>
</template>
