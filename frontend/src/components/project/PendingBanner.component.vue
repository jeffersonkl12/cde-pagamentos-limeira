<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText } from '@components/ui/typography'
import { ArrowRightIcon, ClockIcon, HandIcon } from '@lucide/vue'
import type { Task } from '@typings/task.types'
import { describeDeadline } from '@utils/date.utils'

defineProps<{
  /** What waits on the person looking at the screen. */
  mine: Task[]
  /** What waits on the other side; shown only when `mine` is empty. */
  theirs: Task[]
  theirName: string
}>()
const emit = defineEmits<{ open: [task: Task] }>()
</script>

<template>
  <section
    v-if="mine.length > 0 && mine[0]"
    class="flex flex-col gap-3 rounded-xl border border-brand/40 bg-brand/8 p-4 sm:flex-row sm:items-center sm:justify-between"
  >
    <div class="flex items-start gap-3">
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground"
      >
        <HandIcon class="size-4" />
      </span>
      <div class="flex flex-col gap-0.5">
        <TypographyText
          as="span"
          size="caption"
          tone="primary"
          class="font-semibold tracking-wide uppercase"
        >
          É a sua vez
        </TypographyText>
        <TypographyText class="font-semibold">{{ mine[0].title }}</TypographyText>
        <TypographyText size="sm" tone="muted">
          {{ mine[0].detail }}
          <template v-if="mine[0].dueOn"> · {{ describeDeadline(mine[0].dueOn) }}</template>
          <template v-if="mine.length > 1"> · e mais {{ mine.length - 1 }} neste projeto</template>
        </TypographyText>
      </div>
    </div>
    <Button class="shrink-0" @click="emit('open', mine[0])">
      {{ mine[0].actionLabel }}
      <ArrowRightIcon />
    </Button>
  </section>
  <section
    v-else-if="theirs.length > 0 && theirs[0]"
    class="flex items-start gap-3 rounded-xl border bg-card p-4"
  >
    <span
      class="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
    >
      <ClockIcon class="size-4" />
    </span>
    <div class="flex flex-col gap-0.5">
      <TypographyText
        as="span"
        size="caption"
        tone="muted"
        class="font-semibold tracking-wide uppercase"
      >
        Agora é a vez de {{ theirName }}
      </TypographyText>
      <TypographyText class="font-semibold">{{ theirs[0].title }}</TypographyText>
      <TypographyText v-if="theirs[0].dueOn" size="sm" tone="muted">
        Prazo: {{ describeDeadline(theirs[0].dueOn) }}
      </TypographyText>
    </div>
  </section>
</template>
