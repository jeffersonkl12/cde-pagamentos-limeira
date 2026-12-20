<script setup lang="ts">
import { Alert, AlertDescription, AlertTitle } from '@components/ui/alert'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { CONTRACT_STAGE, INSTALLMENT_STATUS_VIEW } from '@constants/status.constants'
import { CheckIcon, DownloadIcon, PenLineIcon } from '@lucide/vue'
import type { Contract } from '@typings/proposal.types'
import { formatDate } from '@utils/date.utils'
import { formatCents } from '@utils/format.utils'
import { RouterLink } from 'vue-router'

defineProps<{
  contract: Contract
  canSign: boolean
  canRequestChange: boolean
  projectId: string | null
  showValues: boolean
}>()
const emit = defineEmits<{ sign: []; requestChange: []; download: [] }>()
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>Contrato</CardTitle>
      <CardDescription>
        <template v-if="contract.stage === CONTRACT_STAGE.contract">
          {{
            contract.changeRequest
              ? 'A Limeira está ajustando o contrato conforme o seu pedido.'
              : `A Limeira prepara o contrato e envia até ${contract.sendDueOn ? formatDate(contract.sendDueOn) : 'breve'}.`
          }}
        </template>
        <template v-else>Versão {{ contract.currentVersion }} · {{ contract.fileName }}</template>
      </CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-4">
      <Alert v-if="contract.changeRequest">
        <AlertTitle
          >Alteração pedida em {{ formatDate(contract.changeRequest.requestedAt) }}</AlertTitle
        >
        <AlertDescription>“{{ contract.changeRequest.text }}”</AlertDescription>
      </Alert>

      <template v-if="contract.stage === CONTRACT_STAGE.signature">
        <TypographyText size="sm" tone="muted">
          Assine até {{ contract.signatureDueOn ? formatDate(contract.signatureDueOn) : '' }}. Todos
          os signatários precisam assinar para o contrato valer.
        </TypographyText>
        <ul class="flex flex-col divide-y rounded-lg border">
          <li
            v-for="signatory in contract.signatories"
            :key="signatory.id"
            class="flex items-center justify-between gap-3 p-3"
          >
            <span class="flex flex-col">
              <TypographyText size="sm" class="font-semibold">{{ signatory.name }}</TypographyText>
              <TypographyText size="caption" tone="muted">{{
                signatory.side === 'limeira' ? 'Limeira Engenharia' : 'Sua empresa'
              }}</TypographyText>
            </span>
            <Badge v-if="signatory.signedAt" variant="success"
              ><CheckIcon class="size-3" />Assinou em {{ formatDate(signatory.signedAt) }}</Badge
            >
            <Badge v-else variant="warning">Falta assinar</Badge>
          </li>
        </ul>
        <div class="flex flex-wrap gap-2">
          <Button variant="outline" @click="emit('download')"
            ><DownloadIcon />Ler o contrato</Button
          >
          <Button v-if="canSign" @click="emit('sign')"><PenLineIcon />Assinar contrato</Button>
          <Button v-if="canRequestChange" variant="outline" @click="emit('requestChange')"
            >Pedir alteração</Button
          >
        </div>
      </template>

      <template
        v-if="
          contract.stage === CONTRACT_STAGE.payment ||
          contract.stage === CONTRACT_STAGE.start ||
          contract.stage === CONTRACT_STAGE.started
        "
      >
        <Alert v-if="contract.signedAt">
          <AlertTitle>Contrato assinado em {{ formatDate(contract.signedAt) }}</AlertTitle>
        </Alert>
        <ul class="flex flex-col divide-y rounded-lg border">
          <li
            v-for="installment in contract.installments"
            :key="installment.n"
            class="flex flex-wrap items-center justify-between gap-2 p-3"
          >
            <span class="flex flex-col">
              <TypographyText size="sm" class="font-semibold"
                >Parcela {{ installment.n }} · {{ installment.milestone }}</TypographyText
              >
              <TypographyText v-if="showValues" size="caption" tone="muted"
                >{{ formatCents(installment.valueCents) }} ({{
                  installment.percentage
                }}%)</TypographyText
              >
            </span>
            <Badge :variant="INSTALLMENT_STATUS_VIEW[installment.status].tone">{{
              INSTALLMENT_STATUS_VIEW[installment.status].label
            }}</Badge>
          </li>
        </ul>
        <div class="flex flex-wrap gap-2">
          <Button v-if="contract.stage === CONTRACT_STAGE.payment" as-child
            ><RouterLink to="/pagamentos">Ir para os pagamentos</RouterLink></Button
          >
          <Button v-if="projectId" as-child
            ><RouterLink :to="`/projetos/${projectId}`">Abrir o projeto</RouterLink></Button
          >
        </div>
      </template>

      <Alert v-if="contract.stage === CONTRACT_STAGE.cancelled" variant="destructive">
        <AlertTitle>Contratação cancelada</AlertTitle>
      </Alert>
    </CardContent>
  </Card>
</template>
