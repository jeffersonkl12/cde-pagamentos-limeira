<script setup lang="ts">
import StatusBadge from '@components/common/StatusBadge.component.vue'
import { Alert, AlertDescription, AlertTitle } from '@components/ui/alert'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { Input } from '@components/ui/input'
import { Skeleton } from '@components/ui/skeleton'
import { TypographyText } from '@components/ui/typography'
import { INSTALLMENT_STATUS, INSTALLMENT_STATUS_VIEW } from '@constants/status.constants'
import { CopyIcon, UploadIcon } from '@lucide/vue'
import type { Installment } from '@typings/proposal.types'
import { formatDate } from '@utils/date.utils'
import { formatCents } from '@utils/format.utils'
import { computed } from 'vue'

const props = defineProps<{
  installment: Installment | null
  title: string
  isLoading: boolean
  isTeam: boolean
  canPay: boolean
  showValues: boolean
  pending: boolean
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  copy: [text: string, label: string]
  pickReceipt: []
  charge: []
  markPaid: []
  confirmReceipt: []
  returnReceipt: []
}>()

const isOpenForPayment = computed(() => {
  const status = props.installment?.status
  return (
    status === INSTALLMENT_STATUS.charged ||
    status === INSTALLMENT_STATUS.overdue ||
    status === INSTALLMENT_STATUS.receiptReturned
  )
})
const lastReceipt = computed(() => props.installment?.receipts.at(-1) ?? null)
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription v-if="installment">
          <template v-if="showValues">{{ formatCents(installment.valueCents) }} · </template>
          <template v-if="installment.dueOn">vence em {{ formatDate(installment.dueOn) }}</template>
          <template v-else>ainda sem vencimento</template>
        </DialogDescription>
      </DialogHeader>

      <Skeleton v-if="isLoading || !installment" class="h-40" />
      <div v-else class="flex flex-col gap-4">
        <StatusBadge :view="INSTALLMENT_STATUS_VIEW[installment.status]" class="w-fit" />

        <Alert v-if="installment.status === INSTALLMENT_STATUS.paid">
          <AlertTitle>Parcela paga</AlertTitle>
          <AlertDescription
            >Confirmada em {{ installment.paidAt ? formatDate(installment.paidAt) : '' }}.
            Obrigado!</AlertDescription
          >
        </Alert>

        <Alert v-if="installment.status === INSTALLMENT_STATUS.planned">
          <AlertTitle>Ainda não é hora de pagar</AlertTitle>
          <AlertDescription>
            Esta parcela é cobrada quando a etapa “{{ installment.milestone }}” for concluída.
            Avisamos você por aqui.
          </AlertDescription>
        </Alert>

        <Alert v-if="installment.status === INSTALLMENT_STATUS.receiptSent">
          <AlertTitle>Comprovante em análise</AlertTitle>
          <AlertDescription>
            Enviado em {{ lastReceipt ? formatDate(lastReceipt.sentAt) : '' }}
            ({{ lastReceipt?.fileName }}). A Limeira confirma o pagamento em breve.
          </AlertDescription>
        </Alert>

        <Alert
          v-if="installment.status === INSTALLMENT_STATUS.receiptReturned && lastReceipt"
          variant="destructive"
        >
          <AlertTitle>O comprovante foi devolvido</AlertTitle>
          <AlertDescription
            >{{ lastReceipt.returnReason }} Envie um novo comprovante.</AlertDescription
          >
        </Alert>

        <template v-if="installment.charge && isOpenForPayment">
          <div class="flex flex-col gap-2">
            <TypographyText class="font-semibold">Pagar com Pix</TypographyText>
            <TypographyText size="sm" tone="muted"
              >Copie o código e cole no app do seu banco, na opção “Pix copia e
              cola”.</TypographyText
            >
            <div class="flex gap-2">
              <Input :model-value="installment.charge.pix" readonly aria-label="Código Pix" />
              <Button variant="outline" @click="emit('copy', installment.charge.pix, 'Código Pix')"
                ><CopyIcon />Copiar</Button
              >
            </div>
          </div>
          <div class="flex flex-col gap-2">
            <TypographyText class="font-semibold">Ou pague com boleto</TypographyText>
            <div class="flex gap-2">
              <Input
                :model-value="installment.charge.boleto"
                readonly
                aria-label="Linha digitável do boleto"
              />
              <Button
                variant="outline"
                @click="emit('copy', installment.charge.boleto, 'Linha digitável')"
                ><CopyIcon />Copiar</Button
              >
            </div>
          </div>
        </template>

        <template v-if="canPay && !isTeam && isOpenForPayment">
          <div class="flex flex-col gap-2 rounded-lg bg-muted p-3">
            <TypographyText class="font-semibold">Já pagou?</TypographyText>
            <TypographyText size="sm" tone="muted"
              >Anexe o comprovante (PDF ou imagem) para a Limeira confirmar.</TypographyText
            >
            <Button class="w-fit" :disabled="pending" @click="emit('pickReceipt')"
              ><UploadIcon />Enviar comprovante</Button
            >
          </div>
        </template>
        <Alert v-else-if="!canPay && !isTeam && isOpenForPayment">
          <AlertDescription
            >Só o Master ou o Financeiro da sua empresa paga e envia comprovantes.</AlertDescription
          >
        </Alert>

        <div v-if="installment.receipts.length > 0" class="flex flex-col gap-2">
          <TypographyText size="sm" class="font-semibold">Comprovantes enviados</TypographyText>
          <ul class="flex flex-col divide-y rounded-lg border">
            <li
              v-for="receipt in installment.receipts"
              :key="receipt.id"
              class="flex items-center justify-between gap-2 p-2.5"
            >
              <TypographyText as="span" size="sm" class="min-w-0 truncate"
                >{{ receipt.fileName }} · {{ formatDate(receipt.sentAt) }}</TypographyText
              >
              <Badge
                :variant="
                  receipt.status === 'confirmed'
                    ? 'success'
                    : receipt.status === 'returned'
                      ? 'warning'
                      : 'info'
                "
              >
                {{
                  receipt.status === 'confirmed'
                    ? 'Confirmado'
                    : receipt.status === 'returned'
                      ? 'Devolvido'
                      : 'Em análise'
                }}
              </Badge>
            </li>
          </ul>
        </div>

        <div v-if="isTeam" class="flex flex-wrap gap-2 border-t pt-4">
          <Button
            v-if="installment.status === INSTALLMENT_STATUS.planned"
            :disabled="pending"
            @click="emit('charge')"
            >Liberar cobrança</Button
          >
          <template v-if="installment.status === INSTALLMENT_STATUS.receiptSent">
            <Button :disabled="pending" @click="emit('confirmReceipt')">Confirmar pagamento</Button>
            <Button variant="outline" :disabled="pending" @click="emit('returnReceipt')"
              >Devolver comprovante</Button
            >
          </template>
          <Button
            v-if="isOpenForPayment"
            variant="outline"
            :disabled="pending"
            @click="emit('markPaid')"
            >Marcar como paga</Button
          >
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
