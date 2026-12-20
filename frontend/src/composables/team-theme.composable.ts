import { onScopeDispose, type Ref, watchEffect } from 'vue'

const TEAM_THEME_CLASS = 'theme-team'

/** Gives the whole document (portals included) the dark sidebar of the Limeira team. */
export function useTeamTheme(isTeam: Ref<boolean>): void {
  watchEffect(() => {
    document.documentElement.classList.toggle(TEAM_THEME_CLASS, isTeam.value)
  })
  onScopeDispose(() => document.documentElement.classList.remove(TEAM_THEME_CLASS))
}
