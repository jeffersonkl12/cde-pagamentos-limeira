<script setup lang="ts">
import { Card, CardContent, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import {
  DISCIPLINE_LABEL,
  type Discipline,
  PLAN,
  PLAN_DESCRIPTION,
} from '@constants/phase.constants'
import type { Project } from '@typings/project.types'
import { formatDate } from '@utils/date.utils'
import { formatArea, formatCents } from '@utils/format.utils'
import { computed } from 'vue'

const props = defineProps<{ project: Project; showValue: boolean; plannedEnd: string | null }>()

const disciplines = computed(
  () => Object.entries(props.project.responsibles) as [Discipline, string][],
)
const facts = computed(() => [
  {
    label: 'Plano',
    value: `${props.project.plan} · ${PLAN_DESCRIPTION[props.project.plan ?? PLAN.Lite]}`,
  },
  { label: 'Área', value: formatArea(props.project.areaM2) },
  { label: 'Início', value: formatDate(props.project.startOn) },
  { label: 'Entrega prevista', value: props.plannedEnd ? formatDate(props.plannedEnd) : '—' },
  ...(props.showValue && props.project.valueCents !== null
    ? [{ label: 'Valor do contrato', value: formatCents(props.project.valueCents) }]
    : []),
])
</script>

<template>
  <div class="grid gap-4 md:grid-cols-2">
    <Card>
      <CardHeader><CardTitle>Dados do projeto</CardTitle></CardHeader>
      <CardContent>
        <dl class="flex flex-col divide-y">
          <div
            v-for="fact in facts"
            :key="fact.label"
            class="flex items-start justify-between gap-4 py-2"
          >
            <dt><TypographyText size="sm" tone="muted">{{ fact.label }}</TypographyText></dt>
            <dd class="text-right">
              <TypographyText size="sm" class="font-semibold">{{ fact.value }}</TypographyText>
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle>Quem cuida do seu projeto</CardTitle></CardHeader>
      <CardContent>
        <dl class="flex flex-col divide-y">
          <div class="flex items-start justify-between gap-4 py-2">
            <dt><TypographyText size="sm" tone="muted">Coordenação Limeira</TypographyText></dt>
            <dd class="text-right">
              <TypographyText size="sm" class="font-semibold">{{
                project.coordLimeira?.name ?? '—'
              }}</TypographyText>
            </dd>
          </div>
          <div class="flex items-start justify-between gap-4 py-2">
            <dt>
              <TypographyText size="sm" tone="muted">Quem decide pela sua empresa</TypographyText>
            </dt>
            <dd class="text-right">
              <TypographyText size="sm" class="font-semibold">{{
                project.coordClient?.name ?? 'A definir'
              }}</TypographyText>
            </dd>
          </div>
          <div
            v-for="[ discipline, name ] in disciplines"
            :key="discipline"
            class="flex items-start justify-between gap-4 py-2"
          >
            <dt>
              <TypographyText size="sm" tone="muted">{{
                DISCIPLINE_LABEL[discipline]
              }}</TypographyText>
            </dt>
            <dd class="text-right">
              <TypographyText size="sm" class="font-semibold">{{ name }}</TypographyText>
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  </div>
</template>
