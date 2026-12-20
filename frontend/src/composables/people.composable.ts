import { useAction } from '@composables/action.composable'
import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useResource } from '@composables/resource.composable'
import type { ProjectRole } from '@constants/access.constants'
import {
  fetchPeople,
  fetchStaff,
  resendInvitation,
  setProjectRole,
  updatePerson,
} from '@services/people.service'
import { fetchProjects } from '@services/project.service'
import type { PersonWithAccess } from '@typings/people.types'
import type { Project } from '@typings/project.types'
import { computed, type Ref, ref } from 'vue'

const noPeople: PersonWithAccess[] = []
const noProjects: Project[] = []

/**
 * The people of one client company, or the Limeira team when `clientId` is null,
 * with the projects each one can open.
 */
export function usePeople(clientId: Ref<string | null>) {
  const { me } = useCurrentUser()
  const { canManagePeople } = usePermissions()

  const people = useResource(
    () => (clientId.value ? fetchPeople(clientId.value) : fetchStaff()),
    noPeople,
    [clientId],
  )
  const projects = useResource(fetchProjects, noProjects)

  const projectsOfCompany = computed(() =>
    clientId.value
      ? projects.data.value.filter((item) => item.clientId === clientId.value)
      : projects.data.value,
  )

  const accessPersonId = ref<string | null>(null)
  const accessPerson = computed(
    () => people.data.value.find((item) => item.id === accessPersonId.value) ?? null,
  )

  const resend = useAction((personId: string) => resendInvitation(personId), {
    success: 'Convite reenviado por e-mail.',
  })
  const toggleActive = useAction(
    (person: PersonWithAccess) => updatePerson(person.id, { active: !person.active }),
    { success: 'Acesso atualizado.', onSuccess: people.reload },
  )
  const changeAccess = useAction(
    (personId: string, projectId: string, role: ProjectRole | null) =>
      setProjectRole(personId, projectId, role),
    { success: 'Acesso ao projeto atualizado.', onSuccess: people.reload },
  )

  return {
    me,
    canManagePeople,
    people: people.data,
    projects: projectsOfCompany,
    isFirstLoad: computed(() => people.isFirstLoad.value),
    errorMessage: computed(() => people.errorMessage.value),
    reload: people.reload,
    accessPersonId,
    accessPerson,
    resend,
    toggleActive,
    changeAccess,
  }
}
