import { useAction } from '@composables/action.composable'
import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useResource } from '@composables/resource.composable'
import { PLAN, type Plan } from '@constants/phase.constants'
import { CONTRACT_STAGE } from '@constants/status.constants'
import { fetchContract, requestContractChange, signContract } from '@services/contract.service'
import {
  approveProposal,
  fetchProposal,
  requestProposalAdjustments,
} from '@services/proposal.service'
import type { Contract, Proposal } from '@typings/proposal.types'
import { describeProposalTurn, getProposalStepIndex } from '@utils/proposal.utils'
import { computed, type Ref, ref, watch } from 'vue'

const noProposal: Proposal | null = null
const noContract: Contract | null = null

/** One proposal and, once it is approved, its contract, with the decisions a client can take. */
export function useProposalDetail(proposalId: Ref<string>) {
  const { me, isTeam } = useCurrentUser()
  const { canApproveProposal, canSeeValues } = usePermissions()

  const proposalState = useResource(() => fetchProposal(proposalId.value), noProposal, [proposalId])
  const contractState = useResource(() => fetchContract(proposalId.value), noContract, [proposalId])

  const proposal = proposalState.data
  const contract = contractState.data

  const plan = ref<Plan>(PLAN.Full)
  watch(
    proposal,
    (current) => {
      if (current) plan.value = current.plan ?? current.defaultPlan
    },
    { immediate: true },
  )

  async function reloadAll(): Promise<void> {
    await Promise.all([proposalState.reload(), contractState.reload()])
  }

  const approve = useAction(
    (notes: string) => approveProposal(proposalId.value, { plan: plan.value, notes }),
    {
      success: 'Proposta aprovada! A Limeira vai preparar o contrato.',
      onSuccess: reloadAll,
      toastError: false,
    },
  )
  const adjust = useAction(
    (notes: string) => requestProposalAdjustments(proposalId.value, { notes }),
    { success: 'Pedido de ajustes enviado.', onSuccess: reloadAll, toastError: false },
  )
  const sign = useAction(() => signContract(proposalId.value), {
    success: 'Contrato assinado.',
    onSuccess: reloadAll,
  })
  const requestChange = useAction((text: string) => requestContractChange(proposalId.value, text), {
    success: 'Pedido de alteração enviado.',
    onSuccess: reloadAll,
    toastError: false,
  })

  const stepIndex = computed(() =>
    proposal.value ? getProposalStepIndex(proposal.value, contract.value) : 0,
  )
  const turnText = computed(() =>
    proposal.value ? describeProposalTurn(proposal.value, contract.value, isTeam.value) : '',
  )
  const isCancelled = computed(() => contract.value?.stage === CONTRACT_STAGE.cancelled)

  const canSign = computed(() => {
    const current = contract.value
    if (!current || current.stage !== CONTRACT_STAGE.signature || !me.value) return false
    return current.signatories.some(
      (item) => item.side === 'client' && item.name === me.value?.name && !item.signedAt,
    )
  })
  const canRequestChange = computed(
    () => canApproveProposal.value && contract.value?.stage === CONTRACT_STAGE.signature,
  )

  return {
    proposal,
    contract,
    plan,
    stepIndex,
    turnText,
    isCancelled,
    isTeam,
    canSeeValues,
    canDecide: canApproveProposal,
    canSign,
    canRequestChange,
    isFirstLoad: computed(() => proposalState.isFirstLoad.value),
    errorMessage: computed(
      () => proposalState.errorMessage.value ?? contractState.errorMessage.value,
    ),
    reload: reloadAll,
    approve,
    adjust,
    sign,
    requestChange,
  }
}
