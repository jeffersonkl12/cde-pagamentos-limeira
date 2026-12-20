<script setup lang="ts">
import { TypographyText } from '@components/ui/typography'
import { PHASE_INFO, PHASE_ORDER, type Phase } from '@constants/phase.constants'
import { CheckIcon } from '@lucide/vue'
import type { PhaseSummary } from '@typings/project.types'
import { getTrailState } from '@utils/project.utils'
import { cn } from 'cn'

withDefaults(
  defineProps<{
    phases: PhaseSummary[]
    /** Compact draws only the dots and short names (project cards). */
    compact?: boolean
    selected?: Phase | null
  }>(),
  { compact: false, selected: null },
)

const emit = defineEmits<{ select: [phase: Phase] }>()
</script>

<template>
  <ol class="grid grid-cols-5 gap-1">
    <li v-for="(phase, index) in PHASE_ORDER" :key="phase" class="relative">
      <component
        :is="compact ? 'div' : 'button'"
        :type="compact ? undefined : 'button'"
        :class="
          cn(
            'flex w-full flex-col items-center gap-1.5 rounded-md text-center',
            !compact && 'p-2 transition-colors hover:bg-muted/60',
            !compact && selected === phase && 'bg-muted',
          )
        "
        v-on="compact ? {} : { click: () => emit('select', phase) }"
      >
        <span
          :class="
            cn(
              'relative z-10 flex items-center justify-center rounded-full border-2 bg-background',
              compact ? 'size-6' : 'size-9',
              getTrailState(phases.find((item) => item.phase === phase)) === 'done' &&
                'border-success bg-success text-success-foreground',
              getTrailState(phases.find((item) => item.phase === phase)) === 'current' &&
                'border-brand text-brand',
              getTrailState(phases.find((item) => item.phase === phase)) === 'upcoming' &&
                'border-border text-muted-foreground',
            )
          "
        >
          <CheckIcon
            v-if="getTrailState(phases.find((item) => item.phase === phase)) === 'done'"
            :class="compact ? 'size-3' : 'size-4'"
          />
          <TypographyText v-else as="span" size="caption" class="font-semibold text-current">
            {{ index + 1 }}
          </TypographyText>
        </span>
        <TypographyText
          as="span"
          size="caption"
          :tone="
            getTrailState(phases.find((item) => item.phase === phase)) === 'upcoming'
              ? 'muted'
              : 'default'
          "
          :class="cn('leading-tight', compact && 'hidden sm:block')"
        >
          {{ compact ? PHASE_INFO[phase].short : PHASE_INFO[phase].title }}
        </TypographyText>
      </component>
      <span
        v-if="index < PHASE_ORDER.length - 1"
        :class="
          cn(
            'absolute left-1/2 w-full -translate-y-1/2 bg-border',
            compact ? 'top-3 h-0.5' : 'top-[1.625rem] h-0.5',
            getTrailState(phases.find((item) => item.phase === phase)) === 'done' && 'bg-success',
          )
        "
        aria-hidden="true"
      />
    </li>
  </ol>
</template>
