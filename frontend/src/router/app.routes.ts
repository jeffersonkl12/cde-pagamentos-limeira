import type { RouteRecordRaw } from 'vue-router'

/** Every screen that needs a signed-in person; they share the sidebar shell. */
export const appRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@layout/AppShell.layout.vue'),
    children: [
      {
        path: '',
        name: 'home',
        component: () => import('@pages/home/HomeStart.page.vue'),
        meta: { title: 'Início' },
      },
      {
        path: 'projetos',
        name: 'projects',
        component: () => import('@pages/project/ProjectList.page.vue'),
        meta: { title: 'Projetos' },
      },
      {
        // The tabs of a project are child routes, so a task can link straight to one of them.
        path: 'projetos/:projectId',
        component: () => import('@pages/project/ProjectDetail.page.vue'),
        props: true,
        children: [
          {
            path: '',
            name: 'project',
            component: () => import('@pages/project/ProjectSummary.page.vue'),
            meta: { title: 'Projeto' },
            props: true,
          },
          {
            path: 'notas',
            name: 'project-notes',
            component: () => import('@pages/project/ProjectNotes.page.vue'),
            meta: { title: 'Notas do projeto' },
            props: true,
          },
          {
            path: 'documentos',
            name: 'project-documents',
            component: () => import('@pages/project/ProjectDocuments.page.vue'),
            meta: { title: 'Documentos do projeto' },
            props: true,
          },
          {
            path: 'cronograma',
            name: 'project-schedule',
            component: () => import('@pages/project/ProjectSchedule.page.vue'),
            meta: { title: 'Cronograma do projeto' },
            props: true,
          },
        ],
      },
      {
        path: 'projetos/:projectId/etapas/:phase',
        name: 'project-phase',
        component: () => import('@pages/project/ProjectPhase.page.vue'),
        meta: { title: 'Etapa do projeto' },
        props: true,
      },
      {
        path: 'propostas',
        name: 'proposals',
        component: () => import('@pages/proposal/ProposalList.page.vue'),
        meta: { title: 'Propostas', access: ['proposals'] },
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
        component: () => import('@pages/proposal/ProposalDetail.page.vue'),
        meta: { title: 'Proposta', access: ['proposals'] },
        props: true,
      },
      {
        path: 'pagamentos',
        name: 'payments',
        component: () => import('@pages/finance/FinancePayments.page.vue'),
        meta: { title: 'Pagamentos', access: ['payments'] },
      },
      {
        path: 'pessoas',
        name: 'people',
        component: () => import('@pages/people/PeopleList.page.vue'),
        meta: { title: 'Pessoas', access: ['people', 'client-side'] },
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
