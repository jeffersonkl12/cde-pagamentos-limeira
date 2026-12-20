<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { PHASE_STATUS, type PhaseStatus } from '@constants/phase.constants'
import { CircleCheckIcon } from '@lucide/vue'
import { formatDate } from '@utils/date.utils'

defineProps<{
  status: PhaseStatus
  canApprove: boolean
  cannotApproveReason: string | null
  /** True for the one person who may decide for the client. */
  isDecider: boolean
  deciderName: string
  approvedAt: string | null
  approvedBy: string | null
  adjustmentsNotes: string | null
}>()
const emit = defineEmits<{ approve: []; adjust: [] }>()
</script>

<template>
  <Card v-if="status === PHASE_STATUS.approved" class="border-success/40 bg-success/8">
    <CardContent class="flex items-start gap-3">
      <CircleCheckIcon class="mt-0.5 size-5 shrink-0 text-success" />
      <div class="flex flex-col gap-0.5">
        <TypographyText class="font-semibold">Etapa aprovada</TypographyText>
        <TypographyText size="sm" tone="muted">
          <template v-if="approvedAt">Em {{ formatDate(approvedAt) }}</template>
          <template v-if="approvedBy"> por {{ approvedBy }}</template>
        </TypographyText>
      </div>
    </CardContent>
  </Card>
  <Card v-else-if="status === PHASE_STATUS.inApproval">
    <CardHeader>
      <CardTitle>Sua decisão</CardTitle>
      <CardDescription>
        {{
          isDecider
            ? 'Quando estiver tudo certo, aprove. Se algo precisar mudar, peça ajustes.'
            : `Quem decide por sua empresa é ${deciderName}.`
        }}
      </CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-3">
      <TypographyText v-if="cannotApproveReason" size="sm" tone="warning">{{
        cannotApproveReason
      }}</TypographyText>
      <Button :disabled="!isDecider || !canApprove" @click="emit('approve')"
        >Aprovar esta etapa</Button
      >
      <Button variant="outline" :disabled="!isDecider" @click="emit('adjust')"
        >Pedir ajustes</Button
      >
      <TypographyText size="caption" tone="muted">
        Depois de aprovada, a etapa não pode ser desfeita. Se tiver dúvidas, escreva uma nota antes.
      </TypographyText>
    </CardContent>
  </Card>
  <Card v-else-if="status === PHASE_STATUS.adjustmentsRequested">
    <CardHeader>
      <CardTitle>Ajustes pedidos</CardTitle>
      <CardDescription
        >A Limeira está preparando uma nova versão e vai avisar você.</CardDescription
      >
    </CardHeader>
    <CardContent v-if="adjustmentsNotes"
      ><TypographyText size="sm">“{{ adjustmentsNotes }}”</TypographyText></CardContent
    >
  </Card>
  <Card v-else>
    <CardContent>
      <TypographyText size="sm" tone="muted">
        A aprovação é liberada quando a Limeira compartilhar a versão desta etapa para a sua
        análise.
      </TypographyText>
    </CardContent>
  </Card>
</template>
