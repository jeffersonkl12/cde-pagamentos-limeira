<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { DISCIPLINE_LABEL } from '@constants/phase.constants'
import type { ProposalRequest } from '@typings/proposal.types'
import { formatDate } from '@utils/date.utils'

defineProps<{ request: ProposalRequest; showClient?: boolean; canAnswer?: boolean }>()
const emit = defineEmits<{ issue: []; outOfScope: [] }>()
</script>

<template>
  <Card>
    <CardContent class="flex flex-col gap-2">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex min-w-0 flex-col gap-0.5">
          <TypographyText as="span" size="caption" tone="muted">
            {{ request.id }}<template v-if="showClient"> · {{ request.clientName }}</template> ·
            pedido em {{ formatDate(request.createdAt) }}
          </TypographyText>
          <TypographyText class="font-semibold">{{ request.answers.name }}</TypographyText>
        </div>
        <Badge v-if="request.outOfScope" variant="destructive">Fora do escopo</Badge>
        <Badge v-else-if="canAnswer" variant="brand">Aguardando sua resposta</Badge>
        <Badge v-else variant="info">Em análise pela Limeira</Badge>
      </div>
      <TypographyText size="sm" tone="muted">
        {{ request.answers.kind }} · {{ request.answers.address }} ·
        {{ request.disciplines.map((item) => DISCIPLINE_LABEL[item]).join(', ') }}
      </TypographyText>
      <TypographyText v-if="request.outOfScope" size="sm"
        >Motivo: {{ request.outOfScope.reason }}</TypographyText
      >
      <TypographyText v-else size="sm" tone="muted"
        >{{ canAnswer ? 'Responder o cliente até' : 'A Limeira responde com a proposta até' }}
        {{ formatDate(request.responseDueOn) }}.</TypographyText
      >
      <div v-if="canAnswer && !request.outOfScope" class="flex flex-wrap gap-2 pt-1">
        <Button size="sm" @click="emit('issue')">Preparar proposta</Button>
        <Button size="sm" variant="outline" @click="emit('outOfScope')">Fora do escopo</Button>
      </div>
    </CardContent>
  </Card>
</template>
