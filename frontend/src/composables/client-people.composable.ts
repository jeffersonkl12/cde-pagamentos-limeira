import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useResource } from '@composables/resource.composable'
import { ROLE_LABEL } from '@constants/access.constants'
import { fetchClientPeople, fetchRunningProjects } from '@services/people.service'
import { accessSummary } from '@services/people-rules.service'
import type { PersonRowView } from '@typings/people-view.types'
import type { ApiProject } from '@typings/project-board.types'
import type { ApiUser } from '@typings/register.types'
import { listPt } from '@utils/format.utils'
import { computed } from 'vue'

interface PeopleData {
  people: ApiUser[]
  projects: ApiProject[]
}

const noData: PeopleData = { people: [], projects: [] }

/** Who of the signed-in person's company has access, and to what. */
export function useClientPeople() {
  const { me } = useCurrentUser()
  const { canAddPeople, canEditPeople } = usePermissions()
  const clientId = computed(() => me.value?.client?.id ?? '')
  const domain = computed(() => me.value?.client?.emailDomain ?? '')

  const { data, isFirstLoad, errorMessage, reload } = useResource(async () => {
    const [people, projects] = await Promise.all([
      fetchClientPeople(clientId.value),
      fetchRunningProjects(),
    ])
    return { people, projects }
  }, noData)

  const active = computed(() => data.value.people.filter((person) => person.active))

  const rows = computed<PersonRowView[]>(() =>
    active.value.map((person) => ({
      id: person.id,
      name: person.name,
      email: person.email,
      summary: accessSummary(person, data.value.projects),
      chip: {
        label: ROLE_LABEL.client[person.role] ?? person.role,
        tone: person.role,
      },
      isPending: person.invitationPending,
      isMe: person.id === me.value?.id,
    })),
  )

  const header = computed(() => `${active.value.length} com acesso · e-mails @${domain.value}`)

  /** Without a coordinator nobody writes notes or approves: only the master can fix it. */
  const uncoordinated = computed(() => {
    if (!canEditPeople.value) return null
    const names = data.value.projects
      .filter((project) => project.coordClient === null)
      .map((project) => project.worksite)
    if (names.length === 0) return null
    const one = names.length === 1
    return {
      names: listPt(names),
      rest: `${one ? 'não tem' : 'não têm'} coordenador. Até você indicar alguém, ninguém faz notas nem aprova ${one ? 'nesse projeto' : 'nesses projetos'}.`,
    }
  })

  const footer = computed(() => {
    const who = canEditPeople.value
      ? 'Só o Master edita perfis e acessos; ele pode permitir que Gerentes também adicionem pessoas.'
      : canAddPeople.value
        ? 'Você pode adicionar pessoas; perfis e acessos são editados pelo Master.'
        : 'Perfis e acessos são definidos pelo Master da empresa.'
    return `${who} Só entram e-mails @${domain.value}. Toda mudança fica registrada no histórico dos projetos.`
  })

  return {
    me,
    clientId,
    domain,
    data,
    active,
    rows,
    header,
    uncoordinated,
    footer,
    canAddPeople,
    canEditPeople,
    isFirstLoad,
    errorMessage,
    reload,
  }
}
