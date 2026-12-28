import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useResource } from '@composables/resource.composable'
import { ROLE_LABEL } from '@constants/access.constants'
import { fetchClients } from '@services/client.service'
import { getErrorMessage } from '@services/error.service'
import {
  fetchDesigners,
  fetchStaff,
  fetchTeamProjects,
  setDisciplineAuthor,
  setLimeiraCoordinator,
} from '@services/team.service'
import { assignmentViews, designerSummary, staffSummary } from '@services/team-rules.service'
import type { AssignmentField, AssignmentView, PersonRowView } from '@typings/people-view.types'
import type { ApiProject } from '@typings/project-board.types'
import type { ApiDesigner, ApiUser } from '@typings/register.types'
import { countLabel } from '@utils/format.utils'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

export interface TeamData {
  staff: ApiUser[]
  designers: ApiDesigner[]
  projects: ApiProject[]
  /** Company names by client id; only the master may list the clients. */
  companies: Map<string, string>
}

const noData: TeamData = { staff: [], designers: [], projects: [], companies: new Map() }

/** Limeira's staff and designers, and who does what in each running project. */
export function useTeam() {
  const { me } = useCurrentUser()
  const { canAddPeople, canEditPeople } = usePermissions()

  const { data, isFirstLoad, errorMessage, reload } = useResource(async (): Promise<TeamData> => {
    const [staff, designers, projects, clients] = await Promise.all([
      fetchStaff(),
      fetchDesigners(),
      fetchTeamProjects(),
      canEditPeople.value ? fetchClients() : [],
    ])
    const companies = new Map(clients.map((client) => [client.id, client.tradeName]))
    return { staff, designers, projects, companies }
  }, noData)

  const activeStaff = computed(() => data.value.staff.filter((person) => person.active))
  const activeDesigners = computed(() => data.value.designers.filter((item) => item.active))

  const staffRows = computed<PersonRowView[]>(() =>
    activeStaff.value.map((person) => ({
      id: person.id,
      name: person.name,
      email: person.email,
      summary: staffSummary(person, data.value.projects),
      chip: { label: ROLE_LABEL.limeira[person.role] ?? person.role, tone: person.role },
      isPending: person.invitationPending,
      isMe: person.id === me.value?.id,
    })),
  )
  const designerRows = computed<PersonRowView[]>(() =>
    activeDesigners.value.map((designer) => ({
      id: designer.id,
      name: designer.name,
      email: designer.email ?? '',
      summary: designerSummary(designer, data.value.projects),
      chip: { label: 'Projetista', tone: 'designer' },
      isPending: false,
      isMe: false,
    })),
  )

  const header = computed(
    () =>
      `${countLabel(activeStaff.value.length, 'funcionário', 'funcionários')} · ${countLabel(activeDesigners.value.length, 'projetista', 'projetistas')}`,
  )
  const assignments = computed(() =>
    assignmentViews(data.value.projects, data.value, data.value.companies),
  )

  const isAssigning = ref(false)

  /** A choice counts at once, and goes to the history of the project. */
  async function assign(
    project: AssignmentView,
    field: AssignmentField,
    authorId: string,
  ): Promise<void> {
    if (!authorId || authorId === field.currentId) return
    isAssigning.value = true
    try {
      if (field.key === 'coord') await setLimeiraCoordinator(project.id, authorId)
      else await setDisciplineAuthor(project.id, field.key, authorId)
      toast.success(`Atribuição salva em ${project.worksite}.`)
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      await reload()
      isAssigning.value = false
    }
  }

  return {
    me,
    data,
    staffRows,
    designerRows,
    header,
    assignments,
    isAssigning,
    assign,
    canAddPeople,
    canEditPeople,
    isFirstLoad,
    errorMessage,
    reload,
  }
}
