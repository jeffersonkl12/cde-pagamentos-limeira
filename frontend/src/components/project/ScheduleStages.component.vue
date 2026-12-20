<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { PHASE_INFO } from '@constants/phase.constants'
import type { ScheduleStage } from '@typings/project.types'
import { diffDays, formatDateShort } from '@utils/date.utils'
import { cn } from 'cn'
import { computed } from 'vue'

const props = defineProps<{ stages: ScheduleStage[] }>()

const bounds = computed(() => {
  const starts = props.stages.map((stage) => stage.startOn).sort()
  const ends = props.stages.map((stage) => stage.forecastEndOn).sort()
  return { from: starts[0] ?? '', to: ends.at(-1) ?? '' }
})

function place(stage: ScheduleStage): { left: string; width: string } {
  const total = Math.max(1, diffDays(bounds.value.from, bounds.value.to))
  const left = (diffDays(bounds.value.from, stage.startOn) / total) * 100
  const width = (Math.max(1, diffDays(stage.startOn, stage.forecastEndOn)) / total) * 100
  return { left: `${left}%`, width: `${width}%` }
}

const barTone: Record<ScheduleStage['status'], string> = {
  done: 'bg-success',
  current: 'bg-brand',
  upcoming: 'bg-muted-foreground/40',
}
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>Etapas no calendário</CardTitle>
      <CardDescription
        >A barra mostra quando cada etapa está prevista, já contando eventuais
        atrasos.</CardDescription
      >
    </CardHeader>
    <CardContent>
      <ul class="flex flex-col gap-4">
        <li v-for="stage in stages" :key="stage.phase" class="flex flex-col gap-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <TypographyText class="font-semibold">{{
              PHASE_INFO[stage.phase].title
            }}</TypographyText>
            <div class="flex items-center gap-2">
              <Badge v-if="stage.delayDays > 0" variant="warning"
                >{{ stage.delayDays }} dias de atraso</Badge
              >
              <Badge v-else-if="stage.status === 'done'" variant="success">Concluída</Badge>
              <TypographyText as="span" size="caption" tone="muted">
                {{ formatDateShort(stage.startOn) }} → {{ formatDateShort(stage.forecastEndOn) }}
              </TypographyText>
            </div>
          </div>
          <div class="relative h-2.5 rounded-full bg-muted">
            <span
              :class="cn('absolute inset-y-0 rounded-full', barTone[stage.status])"
              :style="place(stage)"
            />
          </div>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
