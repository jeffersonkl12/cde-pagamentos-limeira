import { useCurrentUser } from '@composables/current-user.composable'
import { useResource } from '@composables/resource.composable'
import { fetchClientSummaries } from '@services/client-summary.service'
import type { ClientSummary, ClientTag } from '@typings/register.types'
import { countLabel, matchesAllWords } from '@utils/format.utils'
import { computed, ref } from 'vue'

const FILTERS: [ClientTag, string][] = [
  ['deliveries', 'Com entregas pendentes'],
  ['client', 'Aguardando o cliente'],
  ['paused', 'Com projeto pausado'],
  ['proposal', 'Com proposta em aberto'],
  ['payment', 'Com pagamento pendente'],
]

const noClients: ClientSummary[] = []

/** The list of companies: search, situation filters and which cards are open. */
export function useClientList() {
  const { me } = useCurrentUser()

  const {
    data: clients,
    isFirstLoad,
    errorMessage,
    reload,
  } = useResource(
    () =>
      fetchClientSummaries({
        id: me.value?.id ?? '',
        isTeam: true,
        // The list already has the companies; the board does not need to fetch them again.
        canListClients: false,
        companyName: '',
      }),
    noClients,
  )

  const query = ref('')
  const selected = ref<ClientTag[]>([])
  const openIds = ref<string[]>([])

  const filters = computed(() =>
    FILTERS.map(([key, label]) => ({
      key,
      label,
      count: clients.value.filter((client) => client.tags.includes(key)).length,
      selected: selected.value.includes(key),
    })),
  )

  const visible = computed(() =>
    clients.value.filter(
      (client) =>
        matchesAllWords(client.searchText, query.value) &&
        (selected.value.length === 0 || selected.value.some((tag) => client.tags.includes(tag))),
    ),
  )

  const resultText = computed(() => {
    if (!query.value.trim() && selected.value.length === 0) return ''
    const total = clients.value.length
    return `${visible.value.length} de ${countLabel(total, 'cliente', 'clientes')}`
  })

  function toggle(key: string): void {
    const tag = FILTERS.find(([item]) => item === key)?.[0]
    if (!tag) return
    selected.value = selected.value.includes(tag)
      ? selected.value.filter((item) => item !== tag)
      : [...selected.value, tag]
  }

  function clear(): void {
    query.value = ''
    selected.value = []
  }

  function toggleOpen(clientId: string): void {
    openIds.value = openIds.value.includes(clientId)
      ? openIds.value.filter((id) => id !== clientId)
      : [...openIds.value, clientId]
  }

  return {
    clients,
    visible,
    query,
    filters,
    resultText,
    openIds,
    toggle,
    clear,
    toggleOpen,
    isFirstLoad,
    errorMessage,
    reload,
  }
}
