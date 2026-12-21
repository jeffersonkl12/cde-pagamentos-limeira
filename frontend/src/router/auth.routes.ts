import type { RouteRecordRaw } from 'vue-router'

export const authRoutes: RouteRecordRaw[] = [
  {
    path: '/entrar',
    name: 'login',
    component: () => import('@pages/auth/AuthLogin.page.vue'),
    meta: { public: true, title: 'Entrar' },
  },
  {
    // The invitation e-mail of the api links here (spec S-48).
    path: '/definir-senha',
    name: 'set-password',
    component: () => import('@pages/auth/AuthSetPassword.page.vue'),
    meta: { public: true, title: 'Definir senha' },
  },
  {
    path: '/recuperar-senha',
    name: 'forgot-password',
    component: () => import('@pages/auth/AuthForgotPassword.page.vue'),
    meta: { public: true, title: 'Recuperar senha' },
  },
]
