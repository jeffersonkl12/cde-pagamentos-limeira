<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { TypographyText } from '@components/ui/typography'
import { ChevronRightIcon } from '@lucide/vue'
import type { Task } from '@typings/task.types'
import { describeDeadline } from '@utils/date.utils'

defineProps<{ tasks: Task[] }>()
const emit = defineEmits<{ open: [task: Task] }>()
</script>

<template>
  <ul class="flex flex-col divide-y rounded-xl border bg-card">
    <li v-for="task in tasks" :key="task.id">
      <button
        type="button"
        class="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/50"
        @click="emit('open', task)"
      >
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <TypographyText as="span" class="font-semibold">{{ task.title }}</TypographyText>
          <TypographyText as="span" size="sm" tone="muted">{{ task.context }}</TypographyText>
        </span>
        <Badge v-if="task.dueOn" :variant="task.overdue ? 'destructive' : 'muted'" class="shrink-0">
          {{ describeDeadline(task.dueOn) }}
        </Badge>
        <ChevronRightIcon class="size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  </ul>
</template>
