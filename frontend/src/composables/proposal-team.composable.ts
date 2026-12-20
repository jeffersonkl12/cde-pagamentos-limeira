import { useAction } from '@composables/action.composable'
import { usePricingForm } from '@composables/pricing-form.composable'
import { cancelContracting, sendContract, startProject } from '@services/contract.service'
import { renewProposal, reviseProposal } from '@services/proposal.service'
import type { Proposal } from '@typings/proposal.types'
import { computed, type Ref, ref } from 'vue'
import { useRouter } from 'vue-router'

/** What the Limeira team does along the contracting of one proposal. */
export function useProposalTeam(
  proposalId: Ref<string>,
  proposal: Ref<Proposal | null>,
  reload: () => Promise<void>,
) {
  const router = useRouter()
  const pricing = usePricingForm()
  const isRevising = ref(false)
  const isCancelling = ref(false)

  const send = useAction(() => sendContract(proposalId.value), {
    success: 'Contrato enviado para assinatura.',
    onSuccess: reload,
  })
  const start = useAction(
    async () => {
      const project = await startProject(proposalId.value)
      await router.push(`/projetos/${project.id}`)
    },
    { success: 'Projeto aberto. O cliente já pode acompanhar.' },
  )
  const cancel = useAction(() => cancelContracting(proposalId.value), {
    success: 'Contratação cancelada.',
    onSuccess: async () => {
      isCancelling.value = false
      await reload()
    },
    toastError: false,
  })
  const renew = useAction(() => renewProposal(proposalId.value, 15), {
    success: 'Validade renovada por 15 dias.',
    onSuccess: reload,
  })
  const revise = useAction(reviseProposal, {
    success: 'Nova versão da proposta enviada.',
    onSuccess: reload,
    toastError: false,
  })

  function openRevision(): void {
    const current = proposal.value
    if (!current) return
    pricing.load({
      areaM2: current.areaM2,
      validityDays: current.validityDays,
      lite: current.pricePerM2Cents.Lite / 100,
      full: current.pricePerM2Cents.Full / 100,
      ultra: current.pricePerM2Cents.Ultra / 100,
      defaultPlan: current.defaultPlan,
    })
    isRevising.value = true
  }

  async function submitRevision(): Promise<void> {
    const input = await pricing.read()
    if (!input) return
    const { defaultPlan: _ignored, ...revision } = input
    if (await revise.run(proposalId.value, revision)) isRevising.value = false
  }

  const isBusy = computed(
    () => send.isPending.value || start.isPending.value || renew.isPending.value,
  )

  return {
    pricing,
    isRevising,
    isCancelling,
    isBusy,
    send,
    start,
    cancel,
    renew,
    revise,
    openRevision,
    submitRevision,
  }
}
