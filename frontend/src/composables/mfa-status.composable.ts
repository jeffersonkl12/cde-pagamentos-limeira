import { useSessionStore } from '@stores/session.store'
import { formatDateTime } from '@utils/date.utils'
import { computed } from 'vue'

/** The signed-in person's second factor: whether it is on, obliged, and until when it may wait. */
export function useMfaStatus() {
  const session = useSessionStore()

  const isEnabled = computed(() => session.me?.mfa.enabled ?? false)
  const isMandatory = computed(() => session.me?.mfa.mandatory ?? false)
  const graceDeadline = computed(() => {
    const mfa = session.me?.mfa
    if (!mfa?.mandatory || mfa.enabled || !mfa.graceEndsAt) return null
    return formatDateTime(mfa.graceEndsAt)
  })

  return { isEnabled, isMandatory, graceDeadline }
}
