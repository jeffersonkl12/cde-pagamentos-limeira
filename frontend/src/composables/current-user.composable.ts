import { ROLE_LABEL, SIDE } from '@constants/access.constants'
import { useSessionStore } from '@stores/session.store'
import { getFirstName } from '@utils/format.utils'
import { computed } from 'vue'

/** The signed-in person, ready to show: name, role in words, company. */
export function useCurrentUser() {
  const session = useSessionStore()

  const me = computed(() => session.me)
  const isTeam = computed(() => session.me?.side === SIDE.limeira)
  const firstName = computed(() => (session.me ? getFirstName(session.me.name) : ''))
  const roleLabel = computed(() =>
    session.me ? (ROLE_LABEL[session.me.side][session.me.role] ?? session.me.role) : '',
  )
  const companyLabel = computed(() =>
    isTeam.value ? 'Equipe Limeira' : (session.me?.client?.tradeName ?? ''),
  )

  return { me, isTeam, firstName, roleLabel, companyLabel }
}
