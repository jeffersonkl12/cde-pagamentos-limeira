<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ReasonDialog from '@components/common/ReasonDialog.component.vue'
import InstallmentGroup from '@components/finance/InstallmentGroup.component.vue'
import PaymentDialog from '@components/finance/PaymentDialog.component.vue'
import PaymentSummary from '@components/finance/PaymentSummary.component.vue'
import { usePayments } from '@composables/payments.composable'
import { MILESTONE_LABEL } from '@constants/status.constants'
import { computed, ref } from 'vue'

const {
  isTeam,
  canPay,
  canSeeValues,
  groups,
  report,
  installment,
  selectedGroup,
  isOpen,
  isFirstLoad,
  isLoadingDetail,
  errorMessage,
  reload,
  select,
  clearSelection,
  send,
  review,
  charge,
  markPaid,
  copyCode,
  openReceiptPicker,
} = usePayments()

const isReturning = ref(false)

const isDialogOpen = computed({
  get: () => isOpen.value,
  set: (value: boolean) => {
    if (!value) clearSelection()
  },
})
const dialogTitle = computed(() => {
  if (!installment.value || !selectedGroup.value) return 'Parcela'
  const item = selectedGroup.value.items.find((entry) => entry.n === installment.value?.n)
  return `${selectedGroup.value.worksite} · Parcela ${installment.value.n}${item ? ` · ${MILESTONE_LABEL[item.milestone]}` : ''}`
})
const isBusy = computed(
  () =>
    send.isPending.value ||
    review.isPending.value ||
    charge.isPending.value ||
    markPaid.isPending.value,
)

async function returnReceipt(reason: string): Promise<void> {
  if (await review.run('returned', reason)) isReturning.value = false
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <AsyncBlock
      :is-loading="isFirstLoad"
      :error="errorMessage"
      :is-empty="groups.length === 0"
      empty-title="Nenhum pagamento por enquanto"
      empty-text="As parcelas aparecem aqui assim que um contrato for assinado."
      @retry="reload"
    >
      <PaymentSummary v-if="report && canSeeValues" :report="report" />
      <div class="flex flex-col gap-4">
        <InstallmentGroup
          v-for="group in groups"
          :key="group.proposalId"
          :worksite="group.worksite"
          :client-name="group.clientName"
          :items="group.items"
          :is-team="isTeam"
          :show-values="canSeeValues"
          @select="(n) => select(group.proposalId, n)"
        />
      </div>
    </AsyncBlock>

    <PaymentDialog
      v-model:open="isDialogOpen"
      :installment="installment"
      :title="dialogTitle"
      :is-loading="isLoadingDetail"
      :is-team="isTeam"
      :can-pay="canPay"
      :show-values="canSeeValues"
      :pending="isBusy"
      @copy="copyCode"
      @pick-receipt="openReceiptPicker()"
      @charge="charge.run()"
      @mark-paid="markPaid.run()"
      @confirm-receipt="review.run('confirmed', '')"
      @return-receipt="isReturning = true"
    />
    <ReasonDialog
      v-model:open="isReturning"
      title="Devolver comprovante"
      description="O cliente recebe o motivo e pode enviar outro comprovante."
      label="Motivo"
      confirm-label="Devolver comprovante"
      :pending="review.isPending.value"
      :error="review.errorMessage.value"
      @confirm="returnReceipt"
    />
  </section>
</template>
