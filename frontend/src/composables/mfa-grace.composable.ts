import { useSessionStore } from '@stores/session.store'
import { formatDateTime } from '@utils/date.utils'
import { computed } from 'vue'

/** While there is still time: until when the person must turn the second factor on. */
export function useMfaGrace() {
  const session = useSessionStore()

  const deadline = computed(() => {
    const mfa = session.me?.mfa
    if (!mfa?.mandatory || mfa.enabled || !mfa.graceEndsAt) return null
    return formatDateTime(mfa.graceEndsAt)
  })

  return { deadline }
}
