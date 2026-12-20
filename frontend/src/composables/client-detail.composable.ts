import { useResource } from '@composables/resource.composable'
import { fetchClient } from '@services/client.service'
import { fetchProjects } from '@services/project.service'
import { fetchProposals } from '@services/proposal.service'
import type { Client } from '@typings/people.types'
import type { Project } from '@typings/project.types'
import type { Proposal } from '@typings/proposal.types'
import { computed, type Ref } from 'vue'

const noClient: Client | null = null
const noProjects: Project[] = []
const noProposals: Proposal[] = []

/** One client company with its projects and proposals. */
export function useClientDetail(clientId: Ref<string>) {
  const client = useResource(() => fetchClient(clientId.value), noClient, [clientId])
  const projects = useResource(fetchProjects, noProjects)
  const proposals = useResource(fetchProposals, noProposals)

  return {
    client: client.data,
    projects: computed(() =>
      projects.data.value.filter((item) => item.clientId === clientId.value),
    ),
    proposals: computed(() =>
      proposals.data.value.filter((item) => item.clientId === clientId.value),
    ),
    isFirstLoad: computed(() => client.isFirstLoad.value),
    errorMessage: computed(() => client.errorMessage.value),
    reload: client.reload,
  }
}
