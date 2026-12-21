import type { Actor } from '@typings/people.types'

/**
 * Mock only: who the mocked services act as. The identity comes from the api; the data around it does
 * not, so a real client (whose ids match nothing here) sees empty lists.
 */
let currentActor: Actor | null = null

export function setMockActor(actor: Actor | null): void {
  currentActor = actor
}

export function requireMockUser(): Actor {
  if (!currentActor) throw new Error('unauthenticated')
  return currentActor
}
