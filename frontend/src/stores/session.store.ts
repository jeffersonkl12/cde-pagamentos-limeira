import { toActor } from '@services/permission.service'
import type { Me, MfaStatus } from '@typings/auth.types'
import type { Actor } from '@typings/people.types'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/** Who is signed in. Holds no token: the api keeps the session in an HttpOnly cookie. */
export const useSessionStore = defineStore('session', () => {
  const me = ref<Me | null>(null)
  const isRestored = ref(false)

  const actor = computed<Actor | null>(() => (me.value ? toActor(me.value) : null))

  function setMe(next: Me | null): void {
    me.value = next
    isRestored.value = true
  }

  /** After a change to the second factor that this portal just made. */
  function updateMfa(change: Partial<MfaStatus>): void {
    if (me.value) me.value = { ...me.value, mfa: { ...me.value.mfa, ...change } }
  }

  return { me, actor, isRestored, setMe, updateMfa }
})
