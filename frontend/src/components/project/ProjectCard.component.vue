<script setup lang="ts">
import ProgressRing from '@components/common/ProgressRing.component.vue'
import StageTrail from '@components/project/StageTrail.component.vue'
import { Badge } from '@components/ui/badge'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { PHASE_INFO } from '@constants/phase.constants'
import { PHASE_STATUS_VIEW } from '@constants/status.constants'
import { MapPinIcon } from '@lucide/vue'
import type { Project } from '@typings/project.types'
import { formatArea } from '@utils/format.utils'
import { getCurrentPhase, getProgressPercent } from '@utils/project.utils'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

const props = defineProps<{ project: Project; showClient?: boolean }>()

const currentPhase = computed(() => getCurrentPhase(props.project.phases))
const currentStatus = computed(() => {
  const summary = props.project.phases.find((item) => item.phase === currentPhase.value)
  return summary ? PHASE_STATUS_VIEW[summary.status] : null
})
</script>

<template>
  <Card class="transition-shadow hover:shadow-md">
    <RouterLink
      :to="`/projetos/${project.id}`"
      class="block rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <CardContent class="flex flex-col gap-4">
        <div class="flex items-start gap-4">
          <ProgressRing :percent="getProgressPercent(project.phases)" />
          <div class="flex min-w-0 flex-1 flex-col gap-1">
            <TypographyText as="span" size="caption" tone="muted">
              Projeto {{ project.id
              }}<template v-if="showClient"> · {{ project.clientName }}</template>
            </TypographyText>
            <TypographyTitle as="h3" size="sm" class="truncate">{{
              project.worksite
            }}</TypographyTitle>
            <div class="flex items-center gap-1 text-muted-foreground">
              <MapPinIcon class="size-3.5 shrink-0" />
              <TypographyText as="span" size="sm" tone="muted" class="truncate">
                {{ project.location }} · {{ formatArea(project.areaM2) }}
              </TypographyText>
            </div>
          </div>
        </div>
        <StageTrail :phases="project.phases" compact />
        <div class="flex flex-wrap items-center gap-2">
          <Badge v-if="project.cancelled" variant="destructive">Cancelado</Badge>
          <template v-else-if="currentPhase && currentStatus">
            <Badge :variant="currentStatus.tone">{{ currentStatus.label }}</Badge>
            <TypographyText as="span" size="sm" tone="muted">{{
              PHASE_INFO[currentPhase].title
            }}</TypographyText>
          </template>
          <Badge v-else variant="success">Projeto concluído</Badge>
        </div>
      </CardContent>
    </RouterLink>
  </Card>
</template>
