export const PHASE = {
  preliminary: 'preliminary',
  conceptual: 'conceptual',
  basic: 'basic',
  executive: 'executive',
  delivery: 'delivery',
} as const
export type Phase = (typeof PHASE)[keyof typeof PHASE]

export const PHASE_ORDER: Phase[] = [
  PHASE.preliminary,
  PHASE.conceptual,
  PHASE.basic,
  PHASE.executive,
  PHASE.delivery,
]

/** Phases the client approves. The preliminary study and the final delivery have no approval. */
export const APPROVABLE_PHASES: Phase[] = [PHASE.conceptual, PHASE.basic, PHASE.executive]

export const PHASE_STATUS = {
  unavailable: 'unavailable',
  available: 'available',
  inApproval: 'in_approval',
  adjustmentsRequested: 'adjustments_requested',
  approved: 'approved',
} as const
export type PhaseStatus = (typeof PHASE_STATUS)[keyof typeof PHASE_STATUS]

/** What each deliverable looks like: documents, a 3D model with images, drawing sheets or the final files. */
export const PHASE_KIND = {
  documents: 'documents',
  model: 'model',
  sheets: 'sheets',
  delivery: 'delivery',
} as const
export type PhaseKind = (typeof PHASE_KIND)[keyof typeof PHASE_KIND]

export interface PhaseInfo {
  title: string
  short: string
  kind: PhaseKind
  summary: string
  whatWeDeliver: string
  yourPart: string
}

export const PHASE_INFO: Record<Phase, PhaseInfo> = {
  preliminary: {
    title: 'Estudo preliminar',
    short: 'Estudo',
    kind: PHASE_KIND.documents,
    summary: 'Reunimos tudo o que já existe sobre o terreno e as regras da cidade.',
    whatWeDeliver:
      'Briefing, parâmetros urbanísticos, exigências do Código de Obras e consultas de viabilidade.',
    yourPart: 'Enviar o levantamento topográfico, as sondagens e os demais documentos do terreno.',
  },
  conceptual: {
    title: 'Projeto conceitual',
    short: 'Conceitual',
    kind: PHASE_KIND.model,
    summary: 'A primeira ideia do empreendimento: volumes, fachadas e distribuição dos pavimentos.',
    whatWeDeliver: 'Modelo simplificado, imagens das quatro fachadas e o layout de cada pavimento.',
    yourPart: 'Conferir as imagens e o modelo, fazer anotações e aprovar ou pedir ajustes.',
  },
  basic: {
    title: 'Projeto básico',
    short: 'Básico',
    kind: PHASE_KIND.model,
    summary: 'O modelo se completa com estrutura e instalações, e já dá para estimar quantidades.',
    whatWeDeliver: 'Modelo federado das disciplinas contratadas e a planilha de quantitativos.',
    yourPart: 'Conferir o modelo, fazer anotações e aprovar ou pedir ajustes.',
  },
  executive: {
    title: 'Projeto executivo',
    short: 'Executivo',
    kind: PHASE_KIND.sheets,
    summary: 'As pranchas detalhadas, prontas para a obra.',
    whatWeDeliver:
      'Um conjunto de pranchas para cada disciplina contratada, com memoriais e listas.',
    yourPart: 'Comentar as pranchas e aprovar o projeto executivo inteiro.',
  },
  delivery: {
    title: 'Entrega final',
    short: 'Entrega',
    kind: PHASE_KIND.delivery,
    summary: 'Reunimos tudo numa pasta organizada para você guardar e usar na obra.',
    whatWeDeliver:
      'Arquivos finais, documentos de responsabilidade técnica e a pasta completa do projeto.',
    yourPart: 'Baixar a pasta do projeto e guardar uma cópia.',
  },
}

export const DISCIPLINE = { ARQ: 'ARQ', EST: 'EST', HID: 'HID', ELE: 'ELE' } as const
export type Discipline = (typeof DISCIPLINE)[keyof typeof DISCIPLINE]

export const DISCIPLINE_LABEL: Record<Discipline, string> = {
  ARQ: 'Arquitetura',
  EST: 'Estrutura e fundações',
  HID: 'Água e esgoto',
  ELE: 'Energia e SPDA',
}

export const PLAN = { Lite: 'Lite', Full: 'Full', Ultra: 'Ultra' } as const
export type Plan = (typeof PLAN)[keyof typeof PLAN]

export const PLAN_DESCRIPTION: Record<Plan, string> = {
  Lite: 'Arquitetura e estrutura',
  Full: 'Arquitetura, estrutura, hidráulica e elétrica',
  Ultra: 'Tudo do Full, com compatibilização e acompanhamento ampliados',
}

/** Disciplines that make up each plan. */
export const PLAN_DISCIPLINES: Record<Plan, Discipline[]> = {
  Lite: [DISCIPLINE.ARQ, DISCIPLINE.EST],
  Full: [DISCIPLINE.ARQ, DISCIPLINE.EST, DISCIPLINE.HID, DISCIPLINE.ELE],
  Ultra: [DISCIPLINE.ARQ, DISCIPLINE.EST, DISCIPLINE.HID, DISCIPLINE.ELE],
}
