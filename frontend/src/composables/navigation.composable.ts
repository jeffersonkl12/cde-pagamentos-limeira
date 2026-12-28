import { usePermissions } from '@composables/permissions.composable'
import { USER_ROLE } from '@constants/access.constants'
import { useSessionStore } from '@stores/session.store'
import { computed } from 'vue'

export interface NavigationItem {
  label: string
  to: string
  /** Replaces the label on small screens, where the areas share one row. */
  shortLabel?: string
}

/** The areas of the signed-in person: they depend on the side and on what the role may see. */
export function useNavigation() {
  const session = useSessionStore()
  const permissions = usePermissions()

  const items = computed<NavigationItem[]>(() => {
    const list: (NavigationItem | false)[] = [
      { label: 'Projetos', to: '/projetos' },
      permissions.canSeeProposals.value && { label: 'Propostas', to: '/propostas' },
      permissions.canManageClients.value && { label: 'Clientes', to: '/clientes' },
      permissions.isTeam.value && {
        label: 'Acompanhamento',
        shortLabel: 'Acomp.',
        to: '/acompanhamento',
      },
      permissions.canSeePayments.value && { label: 'Pagamentos', to: '/pagamentos' },
      permissions.canSeePeople.value && {
        label: 'Pessoas',
        to: permissions.isTeam.value ? '/equipe' : '/pessoas',
      },
    ]
    return list.filter((item): item is NavigationItem => item !== false)
  })

  const isTeamMaster = computed(
    () => session.me?.side === 'limeira' && session.me.role === USER_ROLE.master,
  )

  return { items, isTeamMaster }
}
