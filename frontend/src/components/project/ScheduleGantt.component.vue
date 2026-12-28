<script setup lang="ts">
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import type { GanttBar, GanttView } from '@typings/project-view.types'

defineProps<{ gantt: GanttView }>()

/** Planned is the upper lane; what happened and what is expected share the lower one. */
const BAR_CLASS: Record<GanttBar['kind'], string> = {
  planned: 'top-1 h-2 bg-border',
  done: 'top-4 h-3 bg-foreground',
  progress: 'top-4 h-3 bg-brand',
  forecast: 'top-4 h-3 border border-dashed border-muted-foreground',
  late: 'top-4 h-3 bg-primary',
}

const LEGEND: { label: string; class: string }[] = [
  { label: 'Planejado', class: 'bg-border' },
  { label: 'Realizado', class: 'bg-foreground' },
  { label: 'Em andamento', class: 'bg-brand' },
  { label: 'Previsão', class: 'border border-dashed border-muted-foreground' },
  { label: 'Atraso', class: 'bg-primary' },
]
</script>

<template>
  <section class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <TypographyTitle as="h3" size="sm">Planejado × realizado</TypographyTitle>
      <ul class="flex flex-wrap gap-x-4 gap-y-1">
        <li v-for="item in LEGEND" :key="item.label" class="flex items-center gap-1.5 caption">
          <span class="h-2.5 w-4 rounded-full" :class="item.class" />{{ item.label }}
        </li>
      </ul>
    </div>
    <div class="overflow-x-auto">
      <div class="min-w-[40rem]">
        <div class="grid grid-cols-[15rem_1fr]">
          <span />
          <div class="relative h-6" aria-hidden="true">
            <span
              v-for="month in gantt.months"
              :key="month.left"
              class="absolute -translate-x-1/2 caption text-muted-foreground"
              :style="{ left: `${month.left}%` }"
              >{{
                month.label
              }}</span
            >
            <span
              class="absolute -translate-x-1/2 caption font-bold text-primary"
              :style="{ left: `${gantt.today}%` }"
              >Hoje</span
            >
          </div>
        </div>
        <ul class="flex flex-col divide-y divide-border">
          <li
            v-for="row in gantt.rows"
            :key="row.name"
            class="grid grid-cols-[15rem_1fr] items-center"
          >
            <div class="flex flex-col py-2 pr-3">
              <span class="body-sm font-bold">{{ row.name }}</span>
              <TypographyText size="caption" :tone="row.isLate ? 'destructive' : 'muted'">{{
                row.text
              }}</TypographyText>
            </div>
            <div class="relative h-9 self-stretch">
              <span
                v-for="month in gantt.months"
                :key="month.left"
                class="absolute inset-y-0 border-l border-border/60"
                :style="{ left: `${month.left}%` }"
              />
              <span
                v-for="(bar, index) in row.bars"
                :key="index"
                class="absolute rounded-full"
                :class="BAR_CLASS[bar.kind]"
                :style="{ left: `${bar.left}%`, width: `${bar.width}%` }"
                :title="bar.title"
              />
              <span
                class="absolute inset-y-0 border-l-2 border-primary"
                :style="{ left: `${gantt.today}%` }"
              />
            </div>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
