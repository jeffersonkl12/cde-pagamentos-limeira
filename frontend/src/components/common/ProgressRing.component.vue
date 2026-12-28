<script setup lang="ts">
import { TypographyText } from '@components/ui/typography'
import { computed } from 'vue'

const props = defineProps<{
  percent: number
  label?: string
  /** On a dark surface. */
  inverted?: boolean
}>()

const clamped = computed(() => Math.min(100, Math.max(0, Math.round(props.percent))))
</script>

<template>
  <div
    class="relative flex size-16 shrink-0 items-center justify-center"
    role="img"
    :aria-label="`${clamped}% concluído`"
  >
    <svg viewBox="0 0 36 36" class="size-full -rotate-90" aria-hidden="true">
      <circle
        cx="18"
        cy="18"
        r="15.9155"
        fill="none"
        :class="inverted ? 'stroke-card/20' : 'stroke-muted'"
        stroke-width="3.5"
      />
      <circle
        cx="18"
        cy="18"
        r="15.9155"
        fill="none"
        class="stroke-brand transition-all"
        stroke-width="3.5"
        stroke-linecap="round"
        pathLength="100"
        :stroke-dasharray="`${clamped} ${100 - clamped}`"
      />
    </svg>
    <TypographyText
      as="span"
      size="sm"
      class="absolute font-semibold"
      :class="inverted && 'text-card'"
      >{{ clamped }}%</TypographyText
    >
  </div>
</template>
