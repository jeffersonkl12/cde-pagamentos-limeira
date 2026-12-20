<script setup lang="ts">
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { type ChartConfig, ChartContainer } from '@components/ui/chart'
import { TypographyText } from '@components/ui/typography'
import { VisAxis, VisGroupedBar, VisXYContainer } from '@unovis/vue'
import { computed } from 'vue'

export interface ProgressBar {
  id: string
  label: string
  planned: number
  actual: number
}

const props = defineProps<{ bars: ProgressBar[] }>()

const config: ChartConfig = {
  planned: { label: 'Esperado', color: 'var(--chart-3)' },
  actual: { label: 'Realizado', color: 'var(--chart-1)' },
}

const data = computed(() => props.bars.map((bar, index) => ({ ...bar, index })))
const barY = [(bar: ProgressBar) => bar.planned, (bar: ProgressBar) => bar.actual]
const tickValues = computed(() => data.value.map((bar) => bar.index))
const barColors = ['var(--color-planned)', 'var(--color-actual)']

function tickLabel(index: number): string {
  return props.bars[Math.round(index)]?.id ?? ''
}
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>Esperado × realizado</CardTitle>
      <CardDescription
        >Quanto cada projeto deveria ter entregue até hoje e quanto entregou.</CardDescription
      >
    </CardHeader>
    <CardContent class="flex flex-col gap-3">
      <ChartContainer :config="config" class="aspect-[2/1] max-h-[20rem]">
        <VisXYContainer :data="data" :y-domain="[0, 100]">
          <VisGroupedBar
            :x="(bar: ProgressBar & { index: number }) => bar.index"
            :y="barY"
            :color="(_: unknown, series: number) => barColors[series]"
            :rounded-corners="2"
          />
          <VisAxis type="x" :tick-format="tickLabel" :tick-values="tickValues" :grid-line="false" />
          <VisAxis type="y" :tick-format="(value: number) => `${value}%`" :num-ticks="5" />
        </VisXYContainer>
      </ChartContainer>
      <ul class="flex flex-wrap gap-4">
        <li class="flex items-center gap-2">
          <span class="size-3 rounded-full bg-chart-3" /><TypographyText
            as="span"
            size="sm"
            tone="muted"
            >Esperado</TypographyText
          >
        </li>
        <li class="flex items-center gap-2">
          <span class="size-3 rounded-full bg-chart-1" /><TypographyText
            as="span"
            size="sm"
            tone="muted"
            >Realizado</TypographyText
          >
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
