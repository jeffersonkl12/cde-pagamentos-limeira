import type { RouteRecordRaw } from 'vue-router'

/** Every screen that needs a signed-in person; they share the top bar shell. */
export const appRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@layout/AppShell.layout.vue'),
    children: [
      {
        path: '',
        name: 'home',
        component: () => import('@pages/home/HomeStart.page.vue'),
        meta: { title: 'Início', board: true },
      },
      {
        path: 'projetos',
        name: 'projects',
        component: () => import('@pages/project/ProjectList.page.vue'),
        meta: { title: 'Projetos', board: true },
      },
      {
        // One screen: the stage and the tab come from the address, so a task can link straight to them.
        path: 'projetos/:projectId',
        name: 'project',
        component: () => import('@pages/project/ProjectDetail.page.vue'),
        meta: { title: 'Projeto' },
        props: true,
      },
      {
        path: 'projetos/:projectId/etapas/:phase',
        name: 'project-phase',
        component: () => import('@pages/project/ProjectDetail.page.vue'),
        meta: { title: 'Projeto' },
        props: true,
      },
      {
        path: 'projetos/:projectId/cronograma',
        name: 'project-schedule',
        component: () => import('@pages/project/ProjectDetail.page.vue'),
        meta: { title: 'Cronograma do projeto' },
        props: (route) => ({ projectId: String(route.params.projectId), tab: 'schedule' }),
      },
      // Old addresses: notes now sit in their stage and documents in their own area.
      { path: 'projetos/:projectId/notas', redirect: (to) => `/projetos/${to.params.projectId}` },
      {
        path: 'projetos/:projectId/documentos',
        redirect: (to) => `/projetos/${to.params.projectId}/etapas/complementary`,
      },
      {
        path: 'propostas',
        name: 'proposals',
        component: () => import('@pages/proposal/ProposalList.page.vue'),
        meta: { title: 'Propostas', board: true, access: ['proposals'] },
        // "?pedido=" opens the details of a request.
        props: (route) => ({
          requestId: typeof route.query.pedido === 'string' ? route.query.pedido : undefined,
        }),
      },
      {
        path: 'propostas/nova',
        name: 'proposal-new',
        component: () => import('@pages/proposal/ProposalNew.page.vue'),
        meta: { title: 'Nova proposta', access: ['proposals', 'client-side'] },
      },
      {
        path: 'propostas/:proposalId',
        name: 'proposal',
        // The same screen as the list, with this proposal open in the reader.
        component: () => import('@pages/proposal/ProposalList.page.vue'),
        meta: { title: 'Proposta', board: true, access: ['proposals'] },
        props: true,
      },
      {
        path: 'pagamentos',
        name: 'payments',
        component: () => import('@pages/finance/FinancePayments.page.vue'),
        meta: { title: 'Pagamentos', board: true, access: ['payments'] },
      },
      {
        path: 'pessoas',
        name: 'people',
        component: () => import('@pages/people/PeopleList.page.vue'),
        meta: { title: 'Pessoas', board: true, access: ['people', 'client-side'] },
      },
      {
        path: 'perfil',
        name: 'profile',
        component: () => import('@pages/account/AccountProfile.page.vue'),
        meta: { title: 'Meu perfil' },
      },
      {
        path: 'avisos',
        name: 'notices',
        component: () => import('@pages/account/NoticeList.page.vue'),
        meta: { title: 'Avisos' },
      },
    ],
  },
]
