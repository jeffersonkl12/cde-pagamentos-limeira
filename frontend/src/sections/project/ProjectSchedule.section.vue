<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import SCurveChart from '@components/project/SCurveChart.component.vue'
import ScheduleStages from '@components/project/ScheduleStages.component.vue'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { useSchedule } from '@composables/schedule.composable'
import { formatDate } from '@utils/date.utils'
import { computed, toRef } from 'vue'

const props = defineProps<{ projectId: string }>()
const { schedule, isFirstLoad, errorMessage, reload } = useSchedule(toRef(props, 'projectId'))

const stats = computed(() => {
  const current = schedule.value
  if (!current) return []
  return [
    { label: 'Já feito', value: `${current.progressPercent}%`, hint: 'do projeto concluído' },
    {
      label: 'Esperado até hoje',
      value: `${current.plannedPercent}%`,
      hint: 'segundo o cronograma',
    },
    {
      label: 'Entrega prevista',
      value: formatDate(current.endForecastOn),
      hint:
        current.delayDays > 0
          ? `${current.delayDays} dias depois do contratado`
          : 'dentro do prazo',
    },
    { label: 'Entrega contratada', value: formatDate(current.endPlannedOn), hint: 'data original' },
  ]
})
</script>

<template>
  <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" :skeletons="3" @retry="reload">
    <div v-if="schedule" class="flex flex-col gap-4">
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card v-for="stat in stats" :key="stat.label">
          <CardContent class="flex flex-col gap-0.5">
            <TypographyText size="sm" tone="muted">{{ stat.label }}</TypographyText>
            <TypographyTitle as="p" size="md">{{ stat.value }}</TypographyTitle>
            <TypographyText size="caption" tone="muted">{{ stat.hint }}</TypographyText>
          </CardContent>
        </Card>
      </div>
      <ScheduleStages :stages="schedule.stages" />
      <SCurveChart :points="schedule.curve" />
    </div>
  </AsyncBlock>
</template>
