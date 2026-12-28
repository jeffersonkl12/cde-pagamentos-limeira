import type { RouteRecordRaw } from 'vue-router'

/** Screens that exist only for the Limeira team; they live inside the same shell. */
export const teamRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@layout/AppShell.layout.vue'),
    children: [
      {
        path: 'clientes',
        name: 'clients',
        component: () => import('@pages/team/ClientList.page.vue'),
        meta: { title: 'Clientes', board: true, access: ['clients'] },
      },
      {
        path: 'clientes/novo',
        name: 'client-new',
        component: () => import('@pages/team/ClientNew.page.vue'),
        meta: { title: 'Novo cliente', access: ['clients'] },
      },
      {
        path: 'clientes/:clientId/editar',
        name: 'client-edit',
        component: () => import('@pages/team/ClientEdit.page.vue'),
        meta: { title: 'Editar cliente', access: ['clients'] },
        props: true,
      },
      {
        path: 'acompanhamento',
        name: 'tracking',
        component: () => import('@pages/team/TrackingOverview.page.vue'),
        meta: { title: 'Acompanhamento', board: true, access: ['team-side'] },
      },
      {
        path: 'equipe',
        name: 'team',
        component: () => import('@pages/team/TeamMembers.page.vue'),
        meta: { title: 'Pessoas', board: true, access: ['team-people'] },
      },
    ],
  },
]
