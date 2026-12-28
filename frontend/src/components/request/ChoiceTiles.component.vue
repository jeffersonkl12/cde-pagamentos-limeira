<script setup lang="ts">
import { Button } from '@components/ui/button'

defineProps<{
  options: readonly { value: string; hint: string; icon: string }[]
  selected: string
  labelledby: string
}>()
const emit = defineEmits<{ pick: [value: string] }>()
</script>

<template>
  <fieldset
    :aria-labelledby="labelledby"
    class="mb-3 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(11.25rem,1fr))] sm:gap-3"
  >
    <Button
      v-for="option in options"
      :key="option.value"
      type="button"
      variant="tile"
      size="tile"
      :aria-pressed="selected === option.value"
      @click="emit('pick', option.value)"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path :d="option.icon" />
      </svg>
      <span class="button-text font-bold">{{ option.value }}</span>
      <span class="body-xs text-muted-foreground">{{ option.hint }}</span>
    </Button>
  </fieldset>
</template>
