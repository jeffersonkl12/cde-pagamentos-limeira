<script setup lang="ts">
import { Card, CardContent } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { PROPOSAL_STEPS } from '@constants/status.constants'
import { CheckIcon } from '@lucide/vue'
import { cn } from 'cn'

defineProps<{ currentIndex: number; turnText: string; cancelled?: boolean }>()
</script>

<template>
  <Card>
    <CardContent class="flex flex-col gap-4">
      <ol class="grid grid-cols-6 gap-1">
        <li
          v-for="(step, index) in PROPOSAL_STEPS"
          :key="step.key"
          class="relative flex flex-col items-center gap-1.5 text-center"
        >
          <span
            :class="
              cn(
                'relative z-10 flex size-8 items-center justify-center rounded-full border-2 bg-background',
                index < currentIndex && 'border-success bg-success text-success-foreground',
                index === currentIndex && !cancelled && 'border-brand text-brand',
                index === currentIndex && cancelled && 'border-destructive text-destructive',
                index > currentIndex && 'border-border text-muted-foreground',
              )
            "
          >
            <CheckIcon v-if="index < currentIndex" class="size-4" />
            <TypographyText v-else as="span" size="caption" class="font-semibold text-current">{{
              index + 1
            }}</TypographyText>
          </span>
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
            v-if="index < PROPOSAL_STEPS.length - 1"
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
      <TypographyText class="font-semibold">{{ turnText }}</TypographyText>
    </CardContent>
  </Card>
</template>
