<script setup lang="ts">
import { Input } from '@components/ui/input'
import { computed, ref } from 'vue'

const props = defineProps<{ modelValue: number | null; id: string; placeholder: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()

const MAX_DIGITS = 7
const isEditing = ref(false)

// Grouped by thousands once the person leaves the field; bare digits while typing.
const shown = computed(() => {
  if (props.modelValue === null) return ''
  return isEditing.value ? String(props.modelValue) : props.modelValue.toLocaleString('pt-BR')
})

function type(value: string | number): void {
  const digits = String(value).replace(/\D/g, '').slice(0, MAX_DIGITS)
  emit('update:modelValue', Number(digits) || null)
}
</script>

<template>
  <div class="flex max-w-55 items-center gap-2">
    <Input
      :id="id"
      :model-value="shown"
      inputmode="numeric"
      maxlength="9"
      :placeholder="placeholder"
      @focus="isEditing = true"
      @blur="isEditing = false"
      @update:model-value="type"
    />
    <span class="body-md">m²</span>
  </div>
</template>
