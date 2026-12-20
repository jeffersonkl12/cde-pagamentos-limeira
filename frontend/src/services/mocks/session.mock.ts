import type { Person } from '@typings/people.types'
import { users } from './people.mock'

/** Mock-only: remembers who signed in so a page reload does not log the demo out. */
const STORAGE_KEY = 'cde-mock-user'

let currentUserId: string | null = window.localStorage.getItem(STORAGE_KEY)

export function setMockUser(userId: string | null): void {
  currentUserId = userId
  if (userId) window.localStorage.setItem(STORAGE_KEY, userId)
  else window.localStorage.removeItem(STORAGE_KEY)
}

export function findMockUser(): Person | null {
  return users.find((user) => user.id === currentUserId && user.active) ?? null
}

export function requireMockUser(): Person {
  const user = findMockUser()
  if (!user) throw new Error('unauthenticated')
  return user
}
