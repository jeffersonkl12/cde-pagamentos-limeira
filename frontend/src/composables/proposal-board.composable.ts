import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useResource } from '@composables/resource.composable'
import { PROPOSAL_FILTERS, PROPOSAL_SEGMENT } from '@constants/proposal.constants'
import { buildProposalCards } from '@services/proposal-card.service'
import { fetchProposalBundle } from '@services/proposal-view.service'
import type {
  ProposalBundle,
  ProposalSegment,
  ProposalTag,
  ProposalViewer,
} from '@typings/proposal-view.types'
import { countLabel, matchesAllWords } from '@utils/format.utils'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

const emptyBundle: ProposalBundle = {
  proposals: [],
  requests: [],
  contracts: {},
  clients: {},
  rules: { installmentPercentages: [], requestAttachmentLimit: 0 },
}

/** The proposals area: what is open and what is history, with its search and situation filters. */
export function useProposalBoard() {
  const { isTeam } = useCurrentUser()
  const { canApproveProposal } = usePermissions()

  const {
    data: bundle,
    isFirstLoad,
    errorMessage,
    reload,
  } = useResource(() => fetchProposalBundle(isTeam.value), emptyBundle)

  const viewer = computed<ProposalViewer>(() => ({
    isTeam: isTeam.value,
    canApprove: canApproveProposal.value,
  }))
  const cards = computed(() => buildProposalCards(bundle.value, viewer.value))

  const segment = ref<ProposalSegment>(PROPOSAL_SEGMENT.open)
  // Another screen may arrive here already searching, such as "Ver projetos deste cliente".
  const route = useRoute()
  const query = ref(typeof route.query.busca === 'string' ? route.query.busca : '')
  const selected = ref<ProposalTag[]>([])

  const inSegment = computed(() => cards.value.filter((card) => card.segment === segment.value))

  const segments = computed(() =>
    [
      { key: PROPOSAL_SEGMENT.open, label: 'Em aberto' },
      { key: PROPOSAL_SEGMENT.history, label: 'Histórico' },
    ].map((item) => ({
      ...item,
      count: cards.value.filter((card) => card.segment === item.key).length,
    })),
  )

  const filters = computed(() =>
    PROPOSAL_FILTERS[segment.value].map((option) => ({
      key: option.tag,
      label: isTeam.value ? option.team : option.client,
      count: inSegment.value.filter((card) => card.tag === option.tag).length,
      selected: selected.value.includes(option.tag),
    })),
  )

  const visible = computed(() =>
    inSegment.value.filter(
      (card) =>
        matchesAllWords(card.searchText, query.value) &&
        (selected.value.length === 0 || selected.value.includes(card.tag)),
    ),
  )

  const resultText = computed(() => {
    if (!query.value.trim() && selected.value.length === 0) return ''
    const total = countLabel(inSegment.value.length, 'proposta', 'propostas')
    return `${visible.value.length} de ${total}`
  })

  function toggle(key: string): void {
    const tag = filters.value.find((option) => option.key === key)?.key
    if (!tag) return
    selected.value = selected.value.includes(tag)
      ? selected.value.filter((item) => item !== tag)
      : [...selected.value, tag]
  }

  function clear(): void {
    query.value = ''
    selected.value = []
  }

  function showSegment(key: ProposalSegment): void {
    segment.value = key
    selected.value = []
  }

  return {
    bundle,
    viewer,
    segment,
    segments,
    query,
    filters,
    visible,
    inSegment,
    resultText,
    toggle,
    clear,
    showSegment,
    isFirstLoad,
    errorMessage,
    reload,
  }
}
