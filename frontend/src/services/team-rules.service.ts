import { USER_ROLE } from '@constants/access.constants'
import { DISCIPLINE_LABEL, type Discipline, PLAN_DISCIPLINES } from '@constants/phase.constants'
import { LIMEIRA_EMAIL_DOMAIN, MIN_REGISTRATION_LENGTH } from '@constants/team.constants'
import type {
  AssignmentView,
  AuthorOption,
  DesignerForm,
  PersonProblem,
  StaffForm,
} from '@typings/people-view.types'
import type { ApiProject } from '@typings/project-board.types'
import type { ApiDesigner, ApiUser } from '@typings/register.types'
import { isValidEmail, listPt } from '@utils/format.utils'

const TITLE_PREFIX = /^(arq|eng)\.\s*/i

export const DUPLICATE_NAME =
  'Já existe um cadastro com esse nome. O nome identifica a pessoa nos documentos e no histórico, então não se repete.'

const isRunning = (project: ApiProject): boolean => !project.cancelled && !project.archived

export function coordinatedBy(userId: string, projects: ApiProject[]): string[] {
  return projects
    .filter((project) => project.coordLimeira.id === userId)
    .map((project) => project.worksite)
}

/** "Arquitetura em Casa Azul", one for each discipline the author signs. */
function signedBy(authorId: string, projects: ApiProject[]): string[] {
  const disciplines: Record<string, string> = DISCIPLINE_LABEL
  return projects.flatMap((project) =>
    (project.responsibles ?? [])
      .filter((item) => item.authorId === authorId)
      .map((item) => `${disciplines[item.discipline] ?? item.discipline} em ${project.worksite}`),
  )
}

const joined = (parts: (string | null)[]): string => parts.filter(Boolean).join(' · ')

function workLines(id: string, projects: ApiProject[]): string[] {
  const coordinated = coordinatedBy(id, projects)
  const signed = signedBy(id, projects)
  return [
    coordinated.length > 0 ? `coordena ${coordinated.join(', ')}` : '',
    signed.length > 0 ? `responsável por ${signed.join('; ')}` : '',
  ]
}

export function staffSummary(person: ApiUser, projects: ApiProject[]): string {
  const work = workLines(person.id, projects)
  const base = () => {
    if (person.role === USER_ROLE.master) return 'Todos os projetos · gerencia clientes e equipe'
    if (person.role === USER_ROLE.manager) {
      return `Todos os projetos${person.canAddPeople ? ' · adiciona pessoas' : ''}`
    }
    return work.some(Boolean) ? '' : 'Nenhum projeto atribuído'
  }
  return joined([base(), person.professionalRegistration, ...work])
}

export function designerSummary(designer: ApiDesigner, projects: ApiProject[]): string {
  const idle = signedBy(designer.id, projects).length === 0
  return joined([
    designer.training,
    idle ? 'nenhuma disciplina atribuída' : '',
    designer.registration,
    ...workLines(designer.id, projects),
  ])
}

/** "Arq." or "Eng.", from the training, ahead of a name that does not carry one. */
export function designerName(name: string, training: string): string {
  const clean = name.trim().replace(/\s+/g, ' ')
  const title = /^arq/i.test(training) ? 'Arq.' : /^eng/i.test(training) ? 'Eng.' : ''
  return title && !TITLE_PREFIX.test(clean) ? `${title} ${clean}` : clean
}

interface Register {
  staff: ApiUser[]
  designers: ApiDesigner[]
}

const sameText = (one: string | null, other: string): boolean =>
  (one ?? '').toLowerCase() === other.toLowerCase()

/** A removed entry with this e-mail is brought back instead of being registered again. */
export function formerEntry<Entry extends { email: string | null; active: boolean }>(
  entries: Entry[],
  email: string,
): Entry | null {
  return entries.find((item) => !item.active && email !== '' && sameText(item.email, email)) ?? null
}

const problem = (field: PersonProblem['field'], message: string): PersonProblem => ({
  field,
  message,
})

function nameProblem(name: string, returning: boolean, register: Register): PersonProblem | null {
  if (name.replace(TITLE_PREFIX, '').length < 3) return problem('name', 'Informe o nome completo.')
  const taken = [...register.staff, ...register.designers].some((item) => sameText(item.name, name))
  return !returning && taken ? problem('name', DUPLICATE_NAME) : null
}

export function newStaffProblem(form: StaffForm, register: Register): PersonProblem | null {
  const name = form.name.trim().replace(/\s+/g, ' ')
  const email = form.email.trim().toLowerCase()
  if (!isValidEmail(email)) return problem('email', 'E-mail inválido.')
  if (!email.endsWith(`@${LIMEIRA_EMAIL_DOMAIN}`)) {
    return problem('email', `Funcionário da Limeira entra com o e-mail @${LIMEIRA_EMAIL_DOMAIN}.`)
  }
  if (register.staff.some((item) => item.active && sameText(item.email, email))) {
    return problem('email', 'Esse e-mail já está cadastrado.')
  }
  if (register.designers.some((item) => sameText(item.email, email))) {
    return problem(
      'email',
      'Esse e-mail é de um projetista: projetistas e funcionários são cadastros separados.',
    )
  }
  return nameProblem(name, formerEntry(register.staff, email) !== null, register)
}

export function registrationProblem(registration: string): PersonProblem | null {
  return registration.trim().length < MIN_REGISTRATION_LENGTH
    ? problem(
        'registration',
        'Informe o registro profissional (CAU ou CREA): ele sai junto do nome nos documentos.',
      )
    : null
}

export function newDesignerProblem(form: DesignerForm, register: Register): PersonProblem | null {
  const email = form.email.trim().toLowerCase()
  const registration = registrationProblem(form.registration)
  if (registration) return registration
  if (email && !isValidEmail(email)) return problem('email', 'E-mail inválido.')
  if (register.designers.some((item) => item.active && sameText(item.email, email) && email)) {
    return problem('email', 'Esse e-mail já está cadastrado.')
  }
  if (email && register.staff.some((item) => sameText(item.email, email))) {
    return problem(
      'email',
      'Esse e-mail é de um funcionário da Limeira: projetistas e funcionários são cadastros separados.',
    )
  }
  return nameProblem(
    designerName(form.name, form.training),
    formerEntry(register.designers, email) !== null,
    register,
  )
}

/** A manager does not coordinate: the projects go to someone else first. */
export function roleProblem(
  person: ApiUser,
  role: string,
  projects: ApiProject[],
): PersonProblem | null {
  const becomesManager = role === USER_ROLE.manager && person.role !== USER_ROLE.manager
  return becomesManager && coordinatedBy(person.id, projects).length > 0
    ? problem(
        null,
        'Essa pessoa coordena projetos e Gerente não coordena: passe a coordenação a outra pessoa nas atribuições antes.',
      )
    : null
}

const signedWorksites = (authorId: string, projects: ApiProject[]): string[] =>
  projects
    .filter(isRunning)
    .filter((project) => project.responsibles?.some((item) => item.authorId === authorId))
    .map((project) => project.worksite)

export function staffRemoval(person: ApiUser, me: string, projects: ApiProject[]) {
  const coordinated = coordinatedBy(person.id, projects)
  const signs = signedWorksites(person.id, projects).length > 0
  const passes =
    coordinated.length > 0
      ? `A coordenação de ${coordinated.join(', ')} passa para você (${me}). `
      : ''
  return {
    title: `Remover o acesso de ${person.name}?`,
    description: `${passes}${signs ? 'As disciplinas dele ficam para você reatribuir.' : ''}`,
    label: 'Remover acesso',
    done: `Acesso de ${person.name} removido.${coordinated.length > 0 ? ` A coordenação de ${listPt(coordinated)} passou para você.` : ''}`,
  }
}

export function designerRemoval(designer: ApiDesigner, projects: ApiProject[]) {
  const signs = signedWorksites(designer.id, projects)
  return {
    title: `Remover ${designer.name} dos projetistas?`,
    description: `O nome continua nos documentos que ele já fez.${signs.length > 0 ? ` As disciplinas dele em ${signs.join(', ')} ficam para você reatribuir.` : ''}`,
    label: 'Remover projetista',
    done: `${designer.name} saiu dos projetistas.${signs.length > 0 ? ' Reatribua as disciplinas dele nas atribuições por projeto.' : ''}`,
  }
}

const options = (entries: { id: string; name: string }[]): AuthorOption[] =>
  entries.map(({ id, name }) => ({ id, name }))

/** Who coordinates each running project and who signs each of its disciplines. */
export function assignmentViews(
  projects: ApiProject[],
  register: Register,
  companies: Map<string, string>,
): AssignmentView[] {
  const active = register.staff.filter((person) => person.active)
  const coordinators = options(active.filter((person) => person.role !== USER_ROLE.manager))
  const authors = [
    ...coordinators,
    ...options(register.designers.filter((designer) => designer.active)),
  ]
  return projects.filter(isRunning).map((project) => ({
    id: project.id,
    worksite: project.worksite,
    caption: companies.get(project.clientId) ?? project.location,
    fields: [
      {
        key: 'coord',
        label: 'Coordenação da Limeira',
        currentId: project.coordLimeira.id,
        currentName: project.coordLimeira.name,
        options: coordinators,
      },
      ...PLAN_DISCIPLINES[project.plan].map((discipline: Discipline) => {
        const current = project.responsibles?.find((item) => item.discipline === discipline)
        return {
          key: discipline,
          label: DISCIPLINE_LABEL[discipline],
          currentId: current?.authorId ?? '',
          currentName: current?.name ?? '',
          options: authors,
        }
      }),
    ],
  }))
}
