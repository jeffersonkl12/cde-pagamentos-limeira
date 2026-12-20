import { useResource } from '@composables/resource.composable'
import { fetchClients } from '@services/client.service'
import type { Client } from '@typings/people.types'
import { matchesText } from '@utils/format.utils'
import { computed, ref } from 'vue'

const noClients: Client[] = []

export function useClientList() {
  const { data, isFirstLoad, errorMessage, reload } = useResource(fetchClients, noClients)
  const query = ref('')
  const visible = computed(() =>
    data.value.filter((client) =>
      matchesText(
        `${client.tradeName} ${client.legalName} ${client.cnpj} ${client.city}`,
        query.value,
      ),
    ),
  )
  return {
    visible,
    total: computed(() => data.value.length),
    query,
    isFirstLoad,
    errorMessage,
    reload,
  }
}
