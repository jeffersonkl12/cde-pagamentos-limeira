<script setup lang="ts">
import StatusBadge from '@components/common/StatusBadge.component.vue'
import { Button } from '@components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { PHASE_INFO, type Phase, type PhaseStatus } from '@constants/phase.constants'
import { PHASE_STATUS_VIEW } from '@constants/status.constants'
import { ArrowRightIcon } from '@lucide/vue'

defineProps<{ phase: Phase; status: PhaseStatus }>()
const emit = defineEmits<{ open: [phase: Phase] }>()
</script>

<template>
  <Card>
    <CardHeader class="flex-row items-start justify-between gap-3">
      <div class="flex flex-col gap-1">
        <TypographyText
          as="span"
          size="caption"
          tone="muted"
          class="font-semibold tracking-wide uppercase"
        >
          Etapa atual
        </TypographyText>
        <CardTitle>{{ PHASE_INFO[phase].title }}</CardTitle>
      </div>
      <StatusBadge :view="PHASE_STATUS_VIEW[status]" />
    </CardHeader>
    <CardContent class="flex flex-col gap-4">
      <TypographyText>{{ PHASE_INFO[phase].summary }}</TypographyText>
      <dl class="grid gap-4 sm:grid-cols-2">
        <div class="flex flex-col gap-1 rounded-lg bg-muted/60 p-3">
          <dt>
            <TypographyText as="span" size="caption" tone="muted" class="font-semibold uppercase"
              >O que entregamos</TypographyText
            >
          </dt>
          <dd><TypographyText size="sm">{{ PHASE_INFO[phase].whatWeDeliver }}</TypographyText></dd>
        </div>
        <div class="flex flex-col gap-1 rounded-lg bg-brand/8 p-3">
          <dt>
            <TypographyText as="span" size="caption" tone="primary" class="font-semibold uppercase"
              >Sua parte</TypographyText
            >
          </dt>
          <dd><TypographyText size="sm">{{ PHASE_INFO[phase].yourPart }}</TypographyText></dd>
        </div>
      </dl>
      <Button class="w-fit" @click="emit('open', phase)">
        Abrir esta etapa
        <ArrowRightIcon />
      </Button>
    </CardContent>
  </Card>
</template>
