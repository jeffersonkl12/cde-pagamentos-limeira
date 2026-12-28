<script setup lang="ts">
import { Label } from '@components/ui/label'

/** The question above a group of choices or a field, with what qualifies it. */
defineProps<{ text: string; hint?: string; for?: string; id?: string }>()
</script>

<template>
  <component
    :is="$props.for ? Label : 'p'"
    :id="id"
    :for="$props.for"
    class="mt-2 body-sm font-bold"
  >
    <span>
      {{ text }}
      <span v-if="hint" class="font-normal text-muted-foreground">{{ hint }}</span>
    </span>
  </component>
</template>
