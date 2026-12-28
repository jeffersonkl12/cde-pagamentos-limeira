import type { PersonForm } from '@typings/people-view.types'
import type { ApiProject } from '@typings/project-board.types'
import type { ApiUser } from '@typings/register.types'
import { createClientPerson, setProjectRole, updatePerson } from './people.service'
import { roleChanges, savedMessage } from './people-rules.service'

export interface PersonSave {
  clientId: string
  /** The person being edited, or null to add one. */
  person: ApiUser | null
  /** Someone with this e-mail who had the access removed: they are let in again. */
  former: ApiUser | null
  form: PersonForm
  projects: ApiProject[]
  /** Only the client master says who does what in each project. */
  canAssign: boolean
  /** Called after each write, so the screen knows something is already saved. */
  onWrite: () => void
}

/** A profile change comes before the projects: the api checks the profile to accept a role. */
async function saveProfile({ clientId, person, former, form, onWrite }: PersonSave) {
  const canAddPeople = form.role === 'manager' && form.canAddPeople
  const phone = form.phone.trim() || undefined
  if (person) {
    if (person.role === form.role && person.canAddPeople === canAddPeople) return person
    const updated = await updatePerson(person, { role: form.role, canAddPeople })
    onWrite()
    return updated
  }
  const data = { name: form.name.trim(), phone, role: form.role, canAddPeople }
  const added = former
    ? await updatePerson(former, { ...data, active: true })
    : await createClientPerson(clientId, { ...data, email: form.email.trim().toLowerCase() })
  onWrite()
  return added
}

/** Resolves to the sentence that says what changed. */
export async function savePerson(save: PersonSave): Promise<string> {
  const saved = await saveProfile(save)
  const changes = save.canAssign ? roleChanges(save.person, save.form, save.projects) : []
  for (const change of changes) {
    await setProjectRole(change.projectId, saved.id, change.role)
    save.onWrite()
  }
  return save.person
    ? savedMessage(saved.name, changes)
    : `${saved.name} adicionado. O convite para criar a senha chega por e-mail.`
}
