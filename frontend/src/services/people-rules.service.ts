import { PROJECT_ROLE, PROJECT_ROLE_LABEL, type ProjectRole } from '@constants/access.constants'
import type { PersonForm, PersonProblem, ProjectChoice, RoleMark } from '@typings/people-view.types'
import type { ApiProject } from '@typings/project-board.types'
import type { ApiUser } from '@typings/register.types'
import { getFirstName, isValidEmail } from '@utils/format.utils'

/** What a client person is in one project (spec 4.1). */
export function projectRoleOf(person: ApiUser, project: ApiProject): ProjectRole | null {
  const coordinates = project.coordClient?.id === person.id
  if (person.role === 'master') return coordinates ? PROJECT_ROLE.coord : PROJECT_ROLE.ver
  if (person.role === 'manager') return PROJECT_ROLE.ver
  if (person.role === 'finance') return null
  return project.assignments?.find((item) => item.userId === person.id)?.role ?? null
}

const worksitesAs = (person: ApiUser, projects: ApiProject[], role: ProjectRole): string[] =>
  projects
    .filter((project) => projectRoleOf(person, project) === role)
    .map((project) => project.worksite)

/** The line under a client person: what they reach. */
export function accessSummary(person: ApiUser, projects: ApiProject[]): string {
  const coordinated = worksitesAs(person, projects, PROJECT_ROLE.coord)
  if (person.role === 'master') {
    const suffix = coordinated.length > 0 ? ` · coordenador em ${coordinated.join(', ')}` : ''
    return `Todos os projetos · gerencia acessos${suffix}`
  }
  if (person.role === 'manager') {
    return 'Todos os projetos, inclusive os novos · só acompanhamento, sem valores'
  }
  if (person.role === 'finance') return 'Propostas e marcos de pagamento'
  const lines = projects.flatMap((project) => {
    const role = projectRoleOf(person, project)
    return role ? [`${PROJECT_ROLE_LABEL[role]} em ${project.worksite}`] : []
  })
  return lines.length > 0 ? lines.join(' · ') : 'Nenhum projeto liberado'
}

export function projectChoices(person: ApiUser | null, projects: ApiProject[]): ProjectChoice[] {
  return projects.map((project) => {
    const current = project.coordClient
    const isCoordinator = current !== null && current.id === person?.id
    return {
      id: project.id,
      worksite: project.worksite,
      location: project.location,
      otherCoordinator: current && !isCoordinator ? current.name : null,
      hasNoCoordinator: current === null,
      isCoordinator,
    }
  })
}

/** The choices the editor opens with; a master is never "Sem acesso". */
export function initialMarks(
  person: ApiUser | null,
  projects: ApiProject[],
): Record<string, RoleMark> {
  return Object.fromEntries(
    projects.map((project) => {
      const current = person ? projectRoleOf(person, project) : null
      return [project.id, current ?? (person?.role === 'master' ? PROJECT_ROLE.ver : 'none')]
    }),
  )
}

export interface RoleChange {
  projectId: string
  worksite: string
  role: ProjectRole | null
  /** The coordinator who becomes a viewer. */
  replaced: string | null
}

/** The role the editor asks to be stored for a project, or nothing when it changes nothing. */
function changedRole(
  form: PersonForm,
  stored: ProjectRole | null,
  projectId: string,
): { role: ProjectRole | null } | null {
  const takesRoles = form.role === 'master' || form.role === 'staff'
  // Manager and finance take no role per project: the api drops their coordination by itself.
  if (!takesRoles) return stored === PROJECT_ROLE.ver ? { role: null } : null
  const mark = form.marks[projectId] ?? 'none'
  const role = mark === 'none' ? null : mark
  // A master sees every project without being listed as a viewer.
  if (role === stored || (form.role === 'master' && role !== PROJECT_ROLE.coord)) return null
  return { role }
}

/** The calls that turn the projects of a person into what the editor shows. */
export function roleChanges(
  person: ApiUser | null,
  form: PersonForm,
  projects: ApiProject[],
): RoleChange[] {
  return projects.flatMap((project) => {
    const stored = project.assignments?.find((item) => item.userId === person?.id)?.role ?? null
    const change = changedRole(form, stored, project.id)
    if (!change) return []
    const current = project.coordClient
    const takesOver = change.role === PROJECT_ROLE.coord && current?.id !== person?.id
    const replaced = takesOver && current ? current.name : null
    return [{ projectId: project.id, worksite: project.worksite, role: change.role, replaced }]
  })
}

export function replaceWarning(coordinator: string): string {
  return `Ao salvar, a coordenação passa de ${coordinator} para esta pessoa. ${getFirstName(coordinator)} fica como Visualização, e as notas e aprovações pendentes passam para o novo coordenador.`
}

export function newPersonProblem(
  form: PersonForm,
  domain: string,
  people: ApiUser[],
): PersonProblem | null {
  const email = form.email.trim().toLowerCase()
  if (!form.name.trim()) return { field: 'name', message: 'Informe o nome.' }
  if (!isValidEmail(email)) return { field: 'email', message: 'Informe um e-mail válido.' }
  if (!email.endsWith(`@${domain}`)) {
    return { field: 'email', message: `Só entram e-mails da empresa: @${domain}.` }
  }
  if (people.some((person) => person.active && person.email.toLowerCase() === email)) {
    return { field: 'email', message: 'Essa pessoa já tem acesso.' }
  }
  return null
}

export function savedMessage(name: string, changes: RoleChange[]): string {
  const moved = changes.flatMap((change) =>
    change.replaced
      ? [`${getFirstName(change.replaced)} passou para Visualização em ${change.worksite}`]
      : [],
  )
  return `Acesso de ${name} salvo.${moved.length > 0 ? ` ${moved.join('; ')}.` : ''}`
}
