export const SIDE = { limeira: 'limeira', client: 'client' } as const
export type Side = (typeof SIDE)[keyof typeof SIDE]

export const USER_ROLE = {
  master: 'master',
  manager: 'manager',
  staff: 'staff',
  finance: 'finance',
} as const
export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE]

/** Role of a person inside one project: the coordinator is the only one who decides. */
export const PROJECT_ROLE = { coord: 'coord', ver: 'ver' } as const
export type ProjectRole = (typeof PROJECT_ROLE)[keyof typeof PROJECT_ROLE]

export const ROLE_LABEL: Record<Side, Partial<Record<UserRole, string>>> = {
  client: {
    master: 'Master',
    manager: 'Gerência',
    finance: 'Financeiro',
    staff: 'Equipe de projeto',
  },
  limeira: { master: 'Master', manager: 'Gerente', staff: 'Coordenador da Limeira' },
}

export const ROLE_DESCRIPTION: Record<Side, Partial<Record<UserRole, string>>> = {
  client: {
    master: 'Vê tudo, inclusive valores. Aprova propostas, assina contratos e gerencia os acessos.',
    manager: 'Acompanha todos os projetos. Não comenta, não aprova e não vê valores.',
    finance: 'Acompanha propostas, contratos e pagamentos.',
    staff: 'Acessa só os projetos liberados para ela.',
  },
  limeira: {
    master: 'Acesso total, inclusive valores, equipe e clientes.',
    manager: 'Acompanha todos os projetos, sem valores.',
    staff: 'Coordena os projetos que lhe foram atribuídos.',
  },
}

/** What each profile allows, as said while choosing one. */
export const ROLE_CHOICE_DESCRIPTION: Record<Side, Partial<Record<UserRole, string>>> = {
  client: {
    master: 'Vê tudo, inclusive valores. Gerencia acessos e indica o coordenador de cada projeto',
    manager:
      'Acompanha todos os projetos, inclusive os novos. Não comenta, não aprova e não vê valores',
    finance: 'Propostas e marcos de pagamento',
    staff: 'Só os projetos liberados abaixo',
  },
  limeira: {
    master: 'Tudo: projetos, propostas, valores, clientes e equipe',
    manager: 'Acompanha todos os projetos; não coordena',
    staff: 'Coordena os projetos atribuídos: é o contato do cliente',
  },
}

export const PROJECT_ROLE_LABEL: Record<ProjectRole, string> = {
  coord: 'Coordenador',
  ver: 'Visualização',
}
