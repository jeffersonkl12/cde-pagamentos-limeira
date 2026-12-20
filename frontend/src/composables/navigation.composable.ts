import { usePermissions } from '@composables/permissions.composable'
import { USER_ROLE } from '@constants/access.constants'
import {
  ActivityIcon,
  BuildingIcon,
  FileTextIcon,
  FolderKanbanIcon,
  HouseIcon,
  UsersIcon,
  WalletIcon,
} from '@lucide/vue'
import { useSessionStore } from '@stores/session.store'
import { type Component, computed } from 'vue'

export interface NavigationItem {
  label: string
  to: string
  icon: Component
  /** Paths that also light this item up (for example a detail page). */
  matches: string[]
}

/** The sidebar entries of the signed-in person: they depend on the side and on what the role may see. */
export function useNavigation() {
  const session = useSessionStore()
  const permissions = usePermissions()

  const items = computed<NavigationItem[]>(() => {
    const list: (NavigationItem | false)[] = [
      { label: 'Início', to: '/', icon: HouseIcon, matches: [] },
      permissions.canSeeClients.value && {
        label: 'Clientes',
        to: '/clientes',
        icon: BuildingIcon,
        matches: ['/clientes'],
      },
      { label: 'Projetos', to: '/projetos', icon: FolderKanbanIcon, matches: ['/projetos'] },
      permissions.canSeeProposals.value && {
        label: 'Propostas',
        to: '/propostas',
        icon: FileTextIcon,
        matches: ['/propostas'],
      },
      permissions.canSeePayments.value && {
        label: 'Pagamentos',
        to: '/pagamentos',
        icon: WalletIcon,
        matches: ['/pagamentos'],
      },
      permissions.isTeam.value && {
        label: 'Acompanhamento',
        to: '/acompanhamento',
        icon: ActivityIcon,
        matches: ['/acompanhamento'],
      },
      permissions.canManagePeople.value && {
        label: permissions.isTeam.value ? 'Equipe' : 'Pessoas',
        to: permissions.isTeam.value ? '/equipe' : '/pessoas',
        icon: UsersIcon,
        matches: ['/equipe', '/pessoas'],
      },
    ]
    return list.filter((item): item is NavigationItem => item !== false)
  })

  const isTeamMaster = computed(
    () => session.me?.side === 'limeira' && session.me.role === USER_ROLE.master,
  )

  return { items, isTeamMaster }
}
