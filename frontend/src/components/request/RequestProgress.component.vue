<script setup lang="ts">
import { REQUEST_STEPS } from '@constants/request.constants'
import { cn } from 'cn'

defineProps<{ current: number }>()
</script>

<template>
  <ol
    class="grid grid-cols-7 gap-1 sm:gap-2"
    :aria-label="`Passo ${current + 1} de ${REQUEST_STEPS.length}`"
  >
    <li
      v-for="(step, index) in REQUEST_STEPS"
      :key="step.key"
      :aria-current="index === current ? 'step' : undefined"
      :class="
        cn(
          'border-t-4 border-card/18 pt-2 caption text-card/60',
          index < current && 'border-brand text-card/80',
          index === current && 'border-brand font-bold text-card',
        )
      "
    >
      <span class="sr-only sm:not-sr-only">{{ step.label }}</span>
    </li>
  </ol>
</template>
