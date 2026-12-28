import type { DesignerForm, PersonProblem, StaffForm } from '@typings/people-view.types'
import type { ApiDesigner, ApiUser } from '@typings/register.types'
import { createDesigner, createStaff, updateDesigner, updateStaff } from './team.service'
import {
  designerName,
  formerEntry,
  newDesignerProblem,
  newStaffProblem,
  registrationProblem,
} from './team-rules.service'

/** Either what is wrong with the form, or the write that resolves to what changed. */
export type TeamSave = { problem: PersonProblem } | { action: () => Promise<string> }

interface Register {
  staff: ApiUser[]
  designers: ApiDesigner[]
}

const INVITE_NOTE = 'O convite para criar a senha chega por e-mail; atribua os projetos abaixo.'

function addStaff(form: StaffForm, register: Register, isMaster: boolean): TeamSave {
  const invalid = newStaffProblem(form, register)
  if (invalid) return { problem: invalid }
  const email = form.email.trim().toLowerCase()
  const former = formerEntry(register.staff, email)
  // Only the master may bring someone back: for anyone else the api says the e-mail is taken.
  const returning = isMaster ? former : null
  const data = {
    role: form.role,
    canAddPeople: form.role === 'manager' && form.canAddPeople,
    phone: form.phone.trim() || undefined,
    professionalRegistration: form.registration.trim() || undefined,
  }
  return {
    action: async () => {
      if (returning) {
        const back = await updateStaff(returning, { ...data, active: true })
        return `${back.name} voltou à equipe com o nome cadastrado. ${INVITE_NOTE}`
      }
      const name = form.name.trim().replace(/\s+/g, ' ')
      const added = await createStaff({ ...data, name, email })
      return `${added.name} entrou na equipe. ${INVITE_NOTE}`
    },
  }
}

export function saveStaff(
  person: ApiUser | null,
  form: StaffForm,
  register: Register,
  isMaster: boolean,
): TeamSave {
  if (!person) return addStaff(form, register, isMaster)
  return {
    action: async () => {
      await updateStaff(person, {
        role: form.role,
        canAddPeople: form.role === 'manager' && form.canAddPeople,
        professionalRegistration: form.registration.trim(),
      })
      return `Cadastro de ${person.name} salvo.`
    },
  }
}

const ASSIGN_NOTE =
  'Atribua as disciplinas abaixo; o nome e o registro vão nos documentos que ele fizer.'

export function saveDesigner(
  designer: ApiDesigner | null,
  form: DesignerForm,
  register: Register,
): TeamSave {
  const registration = form.registration.trim()
  if (designer) {
    const invalid = registrationProblem(registration)
    if (invalid) return { problem: invalid }
    return {
      action: async () => {
        await updateDesigner(designer, { registration })
        return `${designer.name} salvo.`
      },
    }
  }
  const invalid = newDesignerProblem(form, register)
  if (invalid) return { problem: invalid }
  const email = form.email.trim().toLowerCase()
  const former = formerEntry(register.designers, email)
  return {
    action: async () => {
      if (former) {
        await updateDesigner(former, { active: true, registration })
        return `${former.name} voltou aos projetistas. ${ASSIGN_NOTE}`
      }
      const name = designerName(form.name, form.training)
      await createDesigner({
        name,
        training: form.training,
        registration,
        email: email || undefined,
      })
      return `${name} cadastrado como projetista. ${ASSIGN_NOTE}`
    },
  }
}
