<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { Card, CardContent } from '@components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@components/ui/table'
import { TypographyText } from '@components/ui/typography'
import { PHASE_INFO, type Phase } from '@constants/phase.constants'
import type { Project } from '@typings/project.types'
import { formatDate } from '@utils/date.utils'
import { RouterLink } from 'vue-router'

export interface TrackingLine {
  project: Project
  currentPhase: Phase | null
  progressPercent: number
  plannedPercent: number
  delayDays: number
  endForecastOn: string
}

defineProps<{ rows: TrackingLine[] }>()
</script>

<template>
  <Card>
    <CardContent>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Projeto</TableHead>
            <TableHead class="hidden md:table-cell">Etapa atual</TableHead>
            <TableHead>Andamento</TableHead>
            <TableHead class="hidden md:table-cell">Entrega prevista</TableHead>
            <TableHead>Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="row in rows" :key="row.project.id">
            <TableCell>
              <RouterLink :to="`/projetos/${row.project.id}`" class="flex flex-col hover:underline">
                <TypographyText as="span" class="font-semibold">{{
                  row.project.worksite
                }}</TypographyText>
                <TypographyText as="span" size="caption" tone="muted"
                  >{{ row.project.clientName }} · {{ row.project.id }}</TypographyText
                >
              </RouterLink>
            </TableCell>
            <TableCell
              ><TypographyText as="span" size="sm">{{
                row.currentPhase ? PHASE_INFO[row.currentPhase].title : 'Concluído'
              }}</TypographyText></TableCell
            >
            <TableCell
              ><TypographyText as="span" size="sm"
                >{{ row.progressPercent }}% (esperado {{ row.plannedPercent }}%)</TypographyText
              ></TableCell
            >
            <TableCell
              ><TypographyText as="span" size="sm">{{
                formatDate(row.endForecastOn)
              }}</TypographyText></TableCell
            >
            <TableCell>
              <Badge v-if="row.delayDays > 0" variant="warning"
                >{{ row.delayDays }} dias de atraso</Badge
              >
              <Badge v-else variant="success">No prazo</Badge>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </CardContent>
  </Card>
</template>
