<script setup lang="ts">
import PlanChoice from '@components/proposal/PlanChoice.component.vue'
import { Alert, AlertDescription, AlertTitle } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import type { Plan } from '@constants/phase.constants'
import { DownloadIcon } from '@lucide/vue'
import type { Proposal } from '@typings/proposal.types'
import { describeDeadline, formatDate } from '@utils/date.utils'
import { formatArea } from '@utils/format.utils'

defineProps<{ proposal: Proposal; canDecide: boolean; showValues: boolean; deciderHint: string }>()
const plan = defineModel<Plan>('plan', { required: true })
const emit = defineEmits<{ approve: []; adjust: []; download: [] }>()
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>A proposta</CardTitle>
      <CardDescription>
        {{ proposal.worksite }} · {{ proposal.location }} · {{ formatArea(proposal.areaM2) }} ·
        enviada em {{ formatDate(proposal.issuedOn) }}
      </CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-4">
      <Button variant="outline" class="w-fit" @click="emit('download')">
        <DownloadIcon />
        Ler a proposta completa (PDF)
      </Button>

      <template v-if="proposal.effectiveStatus === 'open'">
        <div class="flex flex-col gap-2">
          <TypographyText class="font-semibold"
            >Escolha o plano que combina com o seu projeto</TypographyText
          >
          <PlanChoice
            v-model="plan"
            :prices="proposal.pricePerM2Cents"
            :area-m2="proposal.areaM2"
            :show-values="showValues"
          />
        </div>
        <TypographyText size="sm" tone="muted"
          >Esta proposta vale até {{ formatDate(proposal.expiresOn) }} ({{
            describeDeadline(proposal.expiresOn)
          }}).</TypographyText
        >
        <Alert v-if="!canDecide">
          <AlertDescription>{{ deciderHint }}</AlertDescription>
        </Alert>
        <div class="flex flex-wrap gap-2">
          <Button size="lg" :disabled="!canDecide" @click="emit('approve')"
            >Aprovar proposta</Button
          >
          <Button size="lg" variant="outline" :disabled="!canDecide" @click="emit('adjust')"
            >Pedir ajustes</Button
          >
        </div>
      </template>

      <Alert v-else-if="proposal.effectiveStatus === 'revision'">
        <AlertTitle>Você pediu ajustes</AlertTitle>
        <AlertDescription>
          <p v-if="proposal.adjustments">“{{ proposal.adjustments.notes }}”</p>
          <p v-if="proposal.newVersionDueOn">
            A Limeira envia a nova versão até {{ formatDate(proposal.newVersionDueOn) }}.
          </p>
        </AlertDescription>
      </Alert>

      <Alert v-else-if="proposal.effectiveStatus === 'expired'" variant="destructive">
        <AlertTitle>Proposta expirada</AlertTitle>
        <AlertDescription
          >O prazo de validade acabou em {{ formatDate(proposal.expiresOn) }}. Fale com a Limeira
          para renovar.</AlertDescription
        >
      </Alert>

      <Alert v-else-if="proposal.effectiveStatus === 'approved'">
        <AlertTitle>Proposta aprovada</AlertTitle>
        <AlertDescription>
          Plano {{ proposal.plan }} escolhido em
          {{ proposal.approvedAt ? formatDate(proposal.approvedAt) : '' }}.
          <template v-if="proposal.approvalNotes">
            Observação: “{{ proposal.approvalNotes }}”</template
          >
        </AlertDescription>
      </Alert>
    </CardContent>
  </Card>
</template>
