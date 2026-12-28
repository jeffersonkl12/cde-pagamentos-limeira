<script setup lang="ts">
import ScheduleGantt from '@components/project/ScheduleGantt.component.vue'
import { Progress } from '@components/ui/progress'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import type { ScheduleView } from '@typings/project-view.types'

defineProps<{ schedule: ScheduleView }>()
</script>

<template>
  <div class="flex flex-col gap-5">
    <section class="flex flex-col gap-2">
      <div class="flex items-baseline justify-between gap-2">
        <TypographyTitle as="h2" size="sm">Andamento geral</TypographyTitle>
        <span class="title-md">{{ schedule.percent }}%</span>
      </div>
      <Progress :model-value="schedule.percent" aria-label="Andamento geral do projeto" />
      <TypographyText size="sm" :tone="schedule.isLate ? 'destructive' : 'muted'">{{
        schedule.message
      }}</TypographyText>
    </section>
    <dl class="grid grid-cols-2 gap-4 border-y border-border py-4 lg:grid-cols-4">
      <div v-for="fact in schedule.facts" :key="fact.label" class="flex flex-col gap-1">
        <dt class="eyebrow text-muted-foreground">{{ fact.label }}</dt>
        <dd class="body-sm font-bold">{{ fact.value }}</dd>
      </div>
    </dl>
    <ScheduleGantt :gantt="schedule.gantt" />
  </div>
</template>
