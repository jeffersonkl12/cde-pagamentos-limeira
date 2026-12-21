import { fetchMe, login, logout, setPassword, verifyMfa } from '@services/auth.service'
import { getErrorMessage } from '@services/error.service'
import { useSessionStore } from '@stores/session.store'
import type { LoginInput, MfaAnswer, MfaChallenge, SignInResult } from '@typings/auth.types'
import { toast } from 'vue-sonner'

/** Sign-in, sign-out and the first lookup of the session when the portal opens. */
export function useAuth() {
  const session = useSessionStore()

  /** Returns the challenge when a second step is still due; otherwise the person is signed in. */
  function accept(result: SignInResult): MfaChallenge | null {
    if ('mfaRequired' in result) return result
    session.setMe(result)
    return null
  }

  async function restoreSession(): Promise<void> {
    if (session.isRestored) return
    try {
      session.setMe(await fetchMe())
    } catch (error) {
      // The api could not be asked: stay signed out for now and ask again on the next navigation.
      toast.error(getErrorMessage(error))
    }
  }

  async function signIn(input: LoginInput): Promise<MfaChallenge | null> {
    return accept(await login(input))
  }

  async function completeInvitation(token: string, password: string): Promise<MfaChallenge | null> {
    return accept(await setPassword(token, password))
  }

  async function completeMfa(challenge: string, answer: MfaAnswer): Promise<void> {
    session.setMe(await verifyMfa(challenge, answer))
  }

  async function signOut(): Promise<void> {
    await logout()
    session.setMe(null)
  }

  return { restoreSession, signIn, signOut, completeInvitation, completeMfa }
}
