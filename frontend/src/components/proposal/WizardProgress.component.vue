<script setup lang="ts">
import { TypographyText } from '@components/ui/typography'
import { REQUEST_STEPS } from '@constants/request.constants'
import { CheckIcon } from '@lucide/vue'
import { cn } from 'cn'

defineProps<{ currentIndex: number }>()
const emit = defineEmits<{ select: [index: number] }>()
</script>

<template>
  <nav aria-label="Passos do pedido">
    <ol class="grid grid-cols-5 gap-1">
      <li
        v-for="(step, index) in REQUEST_STEPS"
        :key="step.key"
        class="relative flex flex-col items-center gap-1.5 text-center"
      >
        <button
          type="button"
          :disabled="index >= currentIndex"
          :aria-current="index === currentIndex ? 'step' : undefined"
          :aria-label="`Passo ${index + 1}: ${step.label}`"
          :class="
            cn(
              'relative z-10 flex size-8 items-center justify-center rounded-full border-2 bg-background disabled:cursor-default',
              index < currentIndex && 'border-success bg-success text-success-foreground',
              index === currentIndex && 'border-brand text-brand',
              index > currentIndex && 'border-border text-muted-foreground',
            )
          "
          @click="emit('select', index)"
        >
          <CheckIcon v-if="index < currentIndex" class="size-4" />
          <TypographyText v-else as="span" size="caption" class="font-semibold text-current">{{
            index + 1
          }}</TypographyText>
        </button>
        <TypographyText
          as="span"
          size="caption"
          :tone="index > currentIndex ? 'muted' : 'default'"
          class="hidden sm:block"
          >{{
            step.label
          }}</TypographyText
        >
        <span
          v-if="index < REQUEST_STEPS.length - 1"
          :class="
            cn(
              'absolute top-4 left-1/2 h-0.5 w-full -translate-y-1/2 bg-border',
              index < currentIndex && 'bg-success',
            )
          "
          aria-hidden="true"
        />
      </li>
    </ol>
  </nav>
</template>
