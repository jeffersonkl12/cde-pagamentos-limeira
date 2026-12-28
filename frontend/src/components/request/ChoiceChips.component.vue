<script setup lang="ts">
import { Button } from '@components/ui/button'

/** Pills to pick from; the parent decides whether one or several stay selected. */
defineProps<{
  options: readonly { value: string; label: string }[]
  selected: readonly string[]
  labelledby: string
}>()
const emit = defineEmits<{ pick: [value: string] }>()
</script>

<template>
  <fieldset :aria-labelledby="labelledby" class="mb-3 flex min-w-0 flex-wrap gap-2">
    <Button
      v-for="option in options"
      :key="option.value"
      type="button"
      variant="chip"
      size="choice"
      :aria-pressed="selected.includes(option.value)"
      @click="emit('pick', option.value)"
    >
      {{ option.label }}
    </Button>
  </fieldset>
</template>
