import { useResource } from '@composables/resource.composable'
import { fetchProposalRequests, fetchProposals } from '@services/proposal.service'
import type { Proposal, ProposalRequest } from '@typings/proposal.types'
import { matchesText } from '@utils/format.utils'
import { computed, ref } from 'vue'

export const PROPOSAL_FILTER = {
  all: 'all',
  decision: 'decision',
  progress: 'progress',
  closed: 'closed',
} as const
export type ProposalFilter = (typeof PROPOSAL_FILTER)[keyof typeof PROPOSAL_FILTER]

function matchesFilter(proposal: Proposal, filter: ProposalFilter): boolean {
  const status = proposal.effectiveStatus
  if (filter === PROPOSAL_FILTER.decision) return status === 'open' || status === 'revision'
  if (filter === PROPOSAL_FILTER.progress) return status === 'approved' && !proposal.projectId
  if (filter === PROPOSAL_FILTER.closed) return status === 'expired' || proposal.projectId !== null
  return true
}

const noProposals: Proposal[] = []
const noRequests: ProposalRequest[] = []

export function useProposalList() {
  const proposals = useResource(fetchProposals, noProposals)
  const requests = useResource(fetchProposalRequests, noRequests)
  const filter = ref<ProposalFilter>(PROPOSAL_FILTER.all)
  const query = ref('')

  const visible = computed(() =>
    proposals.data.value.filter(
      (item) =>
        matchesFilter(item, filter.value) &&
        matchesText(`${item.worksite} ${item.id} ${item.clientName ?? ''}`, query.value),
    ),
  )

  /** Requests the client made that are still waiting for a proposal (or were answered as out of scope). */
  const openRequests = computed(() =>
    requests.data.value.filter((item) => item.proposalId === null),
  )

  return {
    visible,
    openRequests,
    filter,
    query,
    isFirstLoad: computed(() => proposals.isFirstLoad.value || requests.isFirstLoad.value),
    errorMessage: computed(() => proposals.errorMessage.value ?? requests.errorMessage.value),
    reload: async () => {
      await Promise.all([proposals.reload(), requests.reload()])
    },
  }
}
