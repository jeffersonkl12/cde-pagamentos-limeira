<script setup lang="ts">
import { Checkbox } from '@components/ui/checkbox'
import { TypographyText } from '@components/ui/typography'
import { cn } from 'cn'

defineProps<{ id: string; label: string; hint?: string; checked: boolean; disabled?: boolean }>()
const emit = defineEmits<{ change: [on: boolean] }>()
</script>

<template>
  <label
    :for="id"
    :class="
      cn(
        'flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 transition-colors hover:border-ring',
        checked && 'border-brand bg-brand/8',
        disabled && 'cursor-default opacity-80 hover:border-border',
      )
    "
  >
    <Checkbox
      :id="id"
      class="mt-0.5"
      :model-value="checked"
      :disabled="disabled"
      @update:model-value="(value) => emit('change', value === true)"
    />
    <span class="flex min-w-0 flex-col gap-0.5">
      <TypographyText as="span" class="font-semibold">{{ label }}</TypographyText>
      <TypographyText v-if="hint" as="span" size="sm" tone="muted">{{ hint }}</TypographyText>
    </span>
  </label>
</template>
