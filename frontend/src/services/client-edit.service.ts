import { NEW_MASTER } from '@constants/client.constants'
import type { ClientEditValues } from '@typings/client-form.types'
import type { ApiClient, ApiUser } from '@typings/register.types'
import { updateClient } from './client.service'
import { editSummary, normalizeDomain, trimPerson } from './client-rules.service'
import { createClientPerson, updatePerson } from './people.service'

export interface ClientChanges {
  values: ClientEditValues
  client: ApiClient
  /** The people of the company who have access. */
  people: ApiUser[]
  /** Called after each write, so the screen knows something is already saved. */
  onWrite: () => void
}

async function saveCompany({ values, client, onWrite }: ClientChanges): Promise<boolean> {
  const next = {
    legalName: values.legalName.trim(),
    tradeName: values.tradeName.trim(),
    city: values.city.trim(),
    emailDomain: normalizeDomain(values.emailDomain),
  }
  const current = { ...client, city: client.city ?? '' }
  const changed =
    next.legalName !== current.legalName ||
    next.tradeName !== current.tradeName ||
    next.city !== current.city ||
    next.emailDomain !== current.emailDomain
  if (!changed) return false
  await updateClient(client.id, client.version, next)
  onWrite()
  return true
}

async function promoteChosen({
  values,
  people,
  onWrite,
}: ClientChanges): Promise<ApiUser | undefined> {
  if (values.newMaster !== NEW_MASTER.existing) return undefined
  const chosen = people.find((person) => person.id === values.existingId)
  if (!chosen) return undefined
  await updatePerson(chosen, { role: 'master' })
  onWrite()
  return chosen
}

async function inviteNew({ values, client, onWrite }: ClientChanges): Promise<string | null> {
  if (values.newMaster !== NEW_MASTER.person) return null
  const person = trimPerson(values.person)
  await createClientPerson(client.id, { ...person, role: 'master', canAddPeople: false })
  onWrite()
  return person.email
}

async function removeLeaving({ values, people, onWrite }: ClientChanges): Promise<string[]> {
  const leaving = people.filter((person) => values.removedIds.includes(person.id))
  for (const person of leaving) {
    await updatePerson(person, { active: false })
    onWrite()
  }
  return leaving.map((person) => person.name)
}

/**
 * The company first, then the new master, and only then whoever leaves: at no moment is the
 * company without one. Resolves to the sentence that says what changed.
 */
export async function saveClientChanges(changes: ClientChanges): Promise<string> {
  const dataChanged = await saveCompany(changes)
  const promoted = await promoteChosen(changes)
  const invited = await inviteNew(changes)
  const removed = await removeLeaving(changes)
  return editSummary({ dataChanged, promoted: promoted?.name ?? null, invited, removed })
}
