<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Input } from '@components/ui/input'

const props = defineProps<{
  modelValue: number | null
  min: number
  max: number
  labelledby: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()

/** From nothing, both buttons land on the smallest value. */
function step(direction: 1 | -1): void {
  const from = props.modelValue ?? (direction > 0 ? 0 : props.min + 1)
  emit('update:modelValue', Math.min(props.max, Math.max(props.min, from + direction)))
}

function type(value: string | number): void {
  const digits = String(value).replace(/\D/g, '')
  emit('update:modelValue', digits ? Math.min(props.max, Number(digits)) || null : null)
}
</script>

<template>
  <fieldset
    :aria-labelledby="labelledby"
    class="flex w-max min-w-0 items-stretch overflow-hidden rounded-md border bg-card"
  >
    <Button
      type="button"
      variant="ghost"
      class="min-h-11.5 w-12 rounded-none title-sm"
      aria-label="Menos"
      @click="step(-1)"
    >
      −
    </Button>
    <Input
      :model-value="modelValue ?? ''"
      inputmode="numeric"
      maxlength="2"
      placeholder="—"
      :aria-labelledby="labelledby"
      class="h-auto w-18 rounded-none border-x border-y-0 text-center title-xs"
      @update:model-value="type"
    />
    <Button
      type="button"
      variant="ghost"
      class="min-h-11.5 w-12 rounded-none title-sm"
      aria-label="Mais"
      @click="step(1)"
    >
      +
    </Button>
  </fieldset>
</template>
