import { useAction } from '@composables/action.composable'
import { PLAN, type Plan } from '@constants/phase.constants'
import { buildProposalDecision, buildProposalReader } from '@services/proposal-card.service'
import { approveProposal, requestAdjustments } from '@services/proposal-view.service'
import type { ProposalBundle, ProposalViewer } from '@typings/proposal-view.types'
import { formatDate } from '@utils/date.utils'
import { computed, type Ref, ref } from 'vue'
import { toast } from 'vue-sonner'

/** Reading a proposal and deciding on it: approve with a plan, or ask for adjustments. */
export function useProposalDecision(
  bundle: Ref<ProposalBundle>,
  viewer: Ref<ProposalViewer>,
  reload: () => Promise<void>,
) {
  const readerId = ref<string | null>(null)
  const decisionId = ref<string | null>(null)
  const plan = ref<Plan>(PLAN.Full)
  const notes = ref('')
  const notesError = ref('')

  const reader = computed(() =>
    readerId.value === null
      ? null
      : buildProposalReader(bundle.value, viewer.value, readerId.value),
  )
  const decision = computed(() =>
    decisionId.value === null
      ? null
      : buildProposalDecision(bundle.value, viewer.value, decisionId.value),
  )

  async function finish(message: string): Promise<void> {
    decisionId.value = null
    readerId.value = null
    toast.success(message)
    await reload()
  }

  const approve = useAction(
    async (id: string) => {
      const chosen = plan.value
      const contract = await approveProposal(id, chosen, notes.value.trim())
      await finish(
        `Proposta aprovada no plano ${chosen}. A Limeira envia o contrato para assinatura até ${formatDate(contract.sendDueOn)}.`,
      )
    },
    { toastError: false },
  )
  const adjust = useAction(
    async (id: string) => {
      const proposal = await requestAdjustments(id, notes.value.trim())
      const due = proposal.newVersionDueOn
        ? ` até ${formatDate(proposal.newVersionDueOn)}`
        : ' em breve'
      await finish(
        `Pedido de ajustes enviado. A Limeira envia a proposta revisada${due}, com aviso no sininho.`,
      )
    },
    { toastError: false },
  )

  function openDecision(id: string): void {
    decisionId.value = id
    plan.value = decision.value?.recommendedPlan ?? PLAN.Full
    notes.value = ''
    notesError.value = ''
    approve.clearError()
    adjust.clearError()
  }

  async function confirmApproval(): Promise<void> {
    notesError.value = ''
    if (decisionId.value) await approve.run(decisionId.value)
  }

  async function confirmAdjustments(): Promise<void> {
    if (!decisionId.value) return
    if (!notes.value.trim()) {
      notesError.value = 'Descreva o ajuste solicitado para que a Limeira possa agir.'
      return
    }
    notesError.value = ''
    await adjust.run(decisionId.value)
  }

  return {
    reader,
    decision,
    plan,
    notes,
    notesError,
    errorMessage: computed(() => approve.errorMessage.value ?? adjust.errorMessage.value),
    isPending: computed(() => approve.isPending.value || adjust.isPending.value),
    openReader: (id: string) => {
      readerId.value = id
    },
    closeReader: () => {
      readerId.value = null
    },
    openDecision,
    closeDecision: () => {
      decisionId.value = null
    },
    confirmApproval,
    confirmAdjustments,
  }
}
