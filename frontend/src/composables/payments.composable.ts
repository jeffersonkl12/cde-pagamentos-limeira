import { useAction } from '@composables/action.composable'
import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useResource } from '@composables/resource.composable'
import {
  chargeInstallment,
  fetchContract,
  markInstallmentPaid,
  reviewReceipt,
  sendReceipt,
} from '@services/contract.service'
import { fetchFinanceReport, fetchMilestones } from '@services/finance.service'
import type { FinanceReport, Milestone } from '@typings/finance.types'
import type { Contract } from '@typings/proposal.types'
import { useClipboard, useFileDialog } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

export interface PaymentGroup {
  proposalId: string
  worksite: string
  clientName: string
  items: Milestone[]
}

interface Selection {
  proposalId: string
  n: number
}

const noMilestones: Milestone[] = []
const noReport: FinanceReport | null = null
const noContract: Contract | null = null

/** The installments of every contract the person can see, and what they can do with each one. */
export function usePayments() {
  const { isTeam } = useCurrentUser()
  const { canPay, canSeeValues } = usePermissions()

  const milestones = useResource(fetchMilestones, noMilestones)
  const report = useResource(fetchFinanceReport, noReport)

  const selection = ref<Selection | null>(null)
  const contractState = useResource(
    async () => (selection.value ? fetchContract(selection.value.proposalId) : null),
    noContract,
    [selection],
  )

  const groups = computed<PaymentGroup[]>(() => {
    const byProposal = new Map<string, PaymentGroup>()
    for (const item of milestones.data.value) {
      const group = byProposal.get(item.proposalId) ?? {
        proposalId: item.proposalId,
        worksite: item.worksite,
        clientName: item.clientName,
        items: [],
      }
      group.items.push(item)
      byProposal.set(item.proposalId, group)
    }
    return [...byProposal.values()]
  })

  const installment = computed(() => {
    const current = selection.value
    if (!current) return null
    return contractState.data.value?.installments.find((item) => item.n === current.n) ?? null
  })
  const selectedGroup = computed(
    () => groups.value.find((group) => group.proposalId === selection.value?.proposalId) ?? null,
  )

  function select(proposalId: string, n: number): void {
    selection.value = { proposalId, n }
  }
  function clearSelection(): void {
    selection.value = null
  }

  async function reloadAll(): Promise<void> {
    await Promise.all([milestones.reload(), report.reload(), contractState.reload()])
  }

  function requireSelection(): Selection {
    if (!selection.value) throw new Error('No installment selected.')
    return selection.value
  }

  const send = useAction(
    (fileName: string) => {
      const current = requireSelection()
      return sendReceipt(current.proposalId, current.n, fileName)
    },
    { success: 'Comprovante enviado. A Limeira confirma em breve.', onSuccess: reloadAll },
  )
  const review = useAction(
    (decision: 'confirmed' | 'returned', reason: string) => {
      const current = requireSelection()
      return reviewReceipt(current.proposalId, current.n, decision, reason)
    },
    { success: 'Comprovante analisado.', onSuccess: reloadAll, toastError: false },
  )
  const charge = useAction(
    () => {
      const current = requireSelection()
      return chargeInstallment(current.proposalId, current.n)
    },
    { success: 'Cobrança liberada.', onSuccess: reloadAll },
  )
  const markPaid = useAction(
    () => {
      const current = requireSelection()
      return markInstallmentPaid(current.proposalId, current.n)
    },
    { success: 'Parcela marcada como paga.', onSuccess: reloadAll },
  )

  const { copy } = useClipboard()
  async function copyCode(text: string, label: string): Promise<void> {
    await copy(text)
    toast.success(`${label} copiado.`)
  }

  const { files, open: openReceiptPicker, reset } = useFileDialog({ multiple: false })
  watch(files, async (list) => {
    const file = list?.item(0)
    if (!file) return
    reset()
    await send.run(file.name)
  })

  return {
    isTeam,
    canPay,
    canSeeValues,
    groups,
    report: report.data,
    installment,
    selectedGroup,
    isOpen: computed(() => selection.value !== null),
    isFirstLoad: computed(() => milestones.isFirstLoad.value),
    isLoadingDetail: computed(() => contractState.isLoading.value && installment.value === null),
    errorMessage: computed(() => milestones.errorMessage.value),
    reload: reloadAll,
    select,
    clearSelection,
    send,
    review,
    charge,
    markPaid,
    copyCode,
    openReceiptPicker,
  }
}
