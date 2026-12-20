<script setup lang="ts">
import StatusBadge from '@components/common/StatusBadge.component.vue'
import { Badge } from '@components/ui/badge'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { PROPOSAL_STATUS_VIEW, PROPOSAL_STATUS_VIEW_TEAM } from '@constants/status.constants'
import { CalendarIcon, MapPinIcon } from '@lucide/vue'
import type { Proposal } from '@typings/proposal.types'
import { describeDeadline, formatDate } from '@utils/date.utils'
import { formatArea } from '@utils/format.utils'
import { RouterLink } from 'vue-router'

const props = defineProps<{ proposal: Proposal; showClient?: boolean; teamView?: boolean }>()
</script>

<template>
  <Card class="transition-shadow hover:shadow-md">
    <RouterLink
      :to="`/propostas/${proposal.id}`"
      class="block rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <CardContent class="flex flex-col gap-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="flex min-w-0 flex-col gap-0.5">
            <TypographyText as="span" size="caption" tone="muted">
              {{ proposal.id }} · versão {{ proposal.revision
              }}<template v-if="showClient"> · {{ proposal.clientName }}</template>
            </TypographyText>
            <TypographyTitle as="h3" size="sm">{{ proposal.worksite }}</TypographyTitle>
          </div>
          <StatusBadge
            :view="
              (props.showClient || props.teamView
                ? PROPOSAL_STATUS_VIEW_TEAM
                : PROPOSAL_STATUS_VIEW)[proposal.effectiveStatus]
            "
          />
        </div>
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          <span class="flex items-center gap-1">
            <MapPinIcon class="size-3.5" />
            <TypographyText as="span" size="sm" tone="muted"
              >{{ proposal.location }} · {{ formatArea(proposal.areaM2) }}</TypographyText
            >
          </span>
          <span class="flex items-center gap-1">
            <CalendarIcon class="size-3.5" />
            <TypographyText as="span" size="sm" tone="muted"
              >Enviada em {{ formatDate(proposal.issuedOn) }}</TypographyText
            >
          </span>
        </div>
        <Badge v-if="proposal.effectiveStatus === 'open'" variant="warning" class="w-fit">
          Válida: {{ describeDeadline(proposal.expiresOn) }}
        </Badge>
      </CardContent>
    </RouterLink>
  </Card>
</template>
