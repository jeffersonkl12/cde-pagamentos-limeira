import { useAuth } from '@composables/auth.composable'
import { appRoutes } from '@router/app.routes'
import { authRoutes } from '@router/auth.routes'
import { teamRoutes } from '@router/team.routes'
import {
  canManageClients,
  canManagePeople,
  canSeeClients,
  canSeePayments,
  canSeeProposals,
  isTeam,
} from '@services/permission.service'
import { useSessionStore } from '@stores/session.store'
import type { Actor } from '@typings/people.types'
import type { RouteAccess } from '@typings/router.types'
import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router'

const accessRules: Record<RouteAccess, (actor: Actor) => boolean> = {
  proposals: canSeeProposals,
  payments: canSeePayments,
  people: canManagePeople,
  clients: (actor) => canSeeClients(actor) || canManageClients(actor),
  'team-people': (actor) => isTeam(actor) && canManagePeople(actor),
  'client-side': (actor) => !isTeam(actor),
  'team-side': isTeam,
}

function isAllowed(to: RouteLocationNormalized, actor: Actor): boolean {
  const required = to.meta.access ?? []
  return required.every((rule) => accessRules[rule](actor))
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    ...authRoutes,
    ...appRoutes,
    ...teamRoutes,
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@pages/error/ErrorNotFound.page.vue'),
      meta: { public: true, title: 'Página não encontrada' },
    },
  ],
  // Changing stage or tab inside a project keeps the reader where they are.
  scrollBehavior: (to, from) =>
    to.params.projectId && to.params.projectId === from.params.projectId ? false : { top: 0 },
})

router.beforeEach(async (to) => {
  const { restoreSession } = useAuth()
  await restoreSession()
  const { me, actor } = useSessionStore()
  const query = to.fullPath === '/' ? {} : { next: to.fullPath }

  if (to.name === 'not-found') return true
  if (!me || !actor) {
    if (to.meta.public) return true
    return { name: 'login', query }
  }
  if (to.name === 'login') return { name: 'home' }
  if (to.name === 'mfa-setup') return me.mfa.enabled ? { name: 'home' } : true
  // Past the grace period the api refuses everything else, so every private screen leads to the enrolment.
  if (me.mfa.setupRequired && !to.meta.public) return { name: 'mfa-setup', query }
  return isAllowed(to, actor) ? true : { name: 'home' }
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · CDE Limeira` : 'CDE Limeira'
})
