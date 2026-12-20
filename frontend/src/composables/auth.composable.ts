import { fetchMe, login, logout, setPassword } from '@services/auth.service'
import { useSessionStore } from '@stores/session.store'
import type { LoginInput } from '@typings/auth.types'

/** Sign-in, sign-out and the first lookup of the session when the portal opens. */
export function useAuth() {
  const session = useSessionStore()

  async function restoreSession(): Promise<void> {
    if (session.isRestored) return
    session.setMe(await fetchMe())
  }

  async function signIn(input: LoginInput): Promise<void> {
    session.setMe(await login(input))
  }

  async function completeInvitation(token: string, password: string): Promise<void> {
    session.setMe(await setPassword(token, password))
  }

  async function signOut(): Promise<void> {
    await logout()
    session.setMe(null)
  }

  return { restoreSession, signIn, signOut, completeInvitation }
}
