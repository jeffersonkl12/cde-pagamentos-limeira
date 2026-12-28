<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { useVModel } from "@vueuse/core"
import { cn } from "cn"

const props = defineProps<{
  class?: HTMLAttributes["class"]
  defaultValue?: string | number
  modelValue?: string | number
}>()

const emits = defineEmits<{
  (e: "update:modelValue", payload: string | number): void
}>()

const modelValue = useVModel(props, "modelValue", emits, {
  passive: true,
  defaultValue: props.defaultValue,
})
</script>

<template>
  <textarea
    v-model="modelValue"
    data-slot="textarea"
    :class="cn('border-input bg-card placeholder:text-muted-foreground aria-invalid:border-destructive flex field-sizing-content min-h-30 w-full resize-y rounded-md border p-3 text-base focus-visible:border-transparent focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:opacity-45', props.class)"
  />
</template>
