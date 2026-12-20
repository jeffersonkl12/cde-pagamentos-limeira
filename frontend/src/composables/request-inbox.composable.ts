import { useAction } from '@composables/action.composable'
import { usePricingForm } from '@composables/pricing-form.composable'
import { issueProposal, markOutOfScope } from '@services/proposal.service'
import type { ProposalRequest } from '@typings/proposal.types'
import { computed, ref } from 'vue'

/** What the Limeira team does with a request: turn it into a proposal or say it is out of scope. */
export function useRequestInbox(onDone: () => Promise<void>) {
  const pricing = usePricingForm()
  const issueTarget = ref<ProposalRequest | null>(null)
  const scopeTarget = ref<ProposalRequest | null>(null)

  function startIssue(request: ProposalRequest): void {
    pricing.load({ areaM2: request.answers.landAreaM2 ?? 1000 })
    issueTarget.value = request
  }

  const issue = useAction(issueProposal, {
    success: 'Proposta enviada ao cliente.',
    onSuccess: onDone,
    toastError: false,
  })
  const outOfScope = useAction(
    (requestId: string, reason: string) => markOutOfScope(requestId, reason),
    {
      success: 'Pedido marcado como fora do escopo.',
      onSuccess: onDone,
      toastError: false,
    },
  )

  async function submitIssue(): Promise<void> {
    const request = issueTarget.value
    const input = await pricing.read()
    if (!request || !input) return
    if (await issue.run({ requestId: request.id, ...input })) issueTarget.value = null
  }

  async function submitOutOfScope(reason: string): Promise<void> {
    const request = scopeTarget.value
    if (request && (await outOfScope.run(request.id, reason))) scopeTarget.value = null
  }

  return {
    pricing,
    issueTarget,
    scopeTarget,
    isIssuing: computed({
      get: () => issueTarget.value !== null,
      set: (value: boolean) => {
        if (!value) issueTarget.value = null
      },
    }),
    isMarkingScope: computed({
      get: () => scopeTarget.value !== null,
      set: (value: boolean) => {
        if (!value) scopeTarget.value = null
      },
    }),
    startIssue,
    submitIssue,
    submitOutOfScope,
    issue,
    outOfScope,
  }
}
