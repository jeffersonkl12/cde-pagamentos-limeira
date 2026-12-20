<script setup lang="ts">
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { type ChartConfig, ChartContainer } from '@components/ui/chart'
import { TypographyText } from '@components/ui/typography'
import type { CurvePoint } from '@typings/project.types'
import { VisAxis, VisLine, VisXYContainer } from '@unovis/vue'
import { formatMonthYear } from '@utils/date.utils'
import { computed } from 'vue'

const props = defineProps<{ points: CurvePoint[] }>()

const config: ChartConfig = {
  planned: { label: 'Planejado', color: 'var(--chart-3)' },
  actual: { label: 'Realizado', color: 'var(--chart-1)' },
  projection: { label: 'Previsão', color: 'var(--chart-2)' },
}

const data = computed(() => props.points.map((point, index) => ({ ...point, index })))

const lineY = [
  (point: CurvePoint) => point.planned,
  (point: CurvePoint) => point.actual ?? undefined,
  (point: CurvePoint) => point.projection ?? undefined,
]
const lineColors = ['var(--color-planned)', 'var(--color-actual)', 'var(--color-projection)']

function tickLabel(index: number): string {
  const point = props.points[Math.round(index)]
  return point ? formatMonthYear(point.on) : ''
}
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>Andamento do projeto</CardTitle>
      <CardDescription
        >Quanto do projeto deveria estar pronto e quanto realmente está.</CardDescription
      >
    </CardHeader>
    <CardContent class="flex flex-col gap-3">
      <ChartContainer :config="config" class="aspect-[2/1] max-h-[22rem]">
        <VisXYContainer :data="data" :y-domain="[0, 100]">
          <VisLine
            :x="(point: CurvePoint & { index: number }) => point.index"
            :y="lineY"
            :color="(_: unknown, series: number) => lineColors[series]"
          />
          <VisAxis type="x" :tick-format="tickLabel" :num-ticks="5" :grid-line="false" />
          <VisAxis type="y" :tick-format="(value: number) => `${value}%`" :num-ticks="5" />
        </VisXYContainer>
      </ChartContainer>
      <ul class="flex flex-wrap gap-4">
        <li
          v-for="(label, key) in {
            planned: 'Planejado',
            actual: 'Realizado',
            projection: 'Previsão',
          }"
          :key="key"
          class="flex items-center gap-2"
        >
          <span class="size-3 rounded-full" :style="{ background: `var(--color-${key})` }" />
          <TypographyText as="span" size="sm" tone="muted">{{ label }}</TypographyText>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
