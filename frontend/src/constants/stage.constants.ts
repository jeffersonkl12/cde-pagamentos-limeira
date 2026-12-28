import type { StageKey } from '@typings/project-view.types'

/** The work areas of a project, in the words of the client's prototype. */
export const STAGES: { key: StageKey; name: string; eyebrow: string; description: string }[] = [
  {
    key: 'preliminary',
    name: 'Estudo preliminar',
    eyebrow: 'Etapa 1 de 4',
    description:
      'Levantamento dos dados existentes: modelo do terreno com as entradas das concessionárias e os documentos que orientam o projeto. Não exige aprovação — concluído pela Limeira, libera o Projeto conceitual.',
  },
  {
    key: 'conceptual',
    name: 'Projeto conceitual',
    eyebrow: 'Etapa 2 de 4',
    description:
      'Modelo simplificado do empreendimento, layout dos pavimentos e imagens das quatro fachadas.',
  },
  {
    key: 'basic',
    name: 'Projeto básico',
    eyebrow: 'Etapa 3 de 4',
    description:
      'Modelo com todas as disciplinas compatibilizadas, materiais e quantitativos — base do orçamento da obra.',
  },
  {
    key: 'executive',
    name: 'Projeto executivo',
    eyebrow: 'Etapa 4 de 4',
    description:
      'Transforma o modelo aprovado no Projeto básico nos documentos formais de execução: as pranchas de todas as disciplinas, publicadas após a aprovação e, depois, arquivadas. As decisões de projeto já foram tomadas.',
  },
  {
    key: 'complementary',
    name: 'Documentos complementares',
    eyebrow: 'Ao longo de todo o projeto',
    description:
      'Memoriais, memórias de cálculo, listas de materiais, especificações, responsabilidade técnica (ART/RRT) e manual de manutenção.',
  },
]

export const DOCUMENT_CATEGORY_LABEL: Record<string, string> = {
  information_management: 'Gestão da informação',
  calculation_reports: 'Memórias de cálculo',
  descriptive_memorials: 'Memoriais descritivos',
  material_lists: 'Listas de materiais e quantitativos',
  technical_specifications: 'Especificações técnicas',
  technical_responsibility: 'Responsabilidade técnica (ART/RRT)',
  reports: 'Relatórios',
  user_manual: 'Manual de uso, operação e manutenção',
}

export const DISCIPLINE_NAME: Record<string, string> = {
  ARQ: 'Arquitetura',
  EST: 'Estrutura e fundações',
  HID: 'Água e esgoto',
  ELE: 'Energia e SPDA',
}

export const PUBLIC_REFERENCES = [
  'Plano Diretor do município',
  'Código de Obras e Edificações do município',
  'Normas técnicas da concessionária de água e esgoto',
  'Normas técnicas da concessionária de energia elétrica',
  'Normas técnicas da concessionária de gás',
]

export const NOTE_KIND_LABEL = {
  comment: 'Comentário',
  question: 'Dúvida',
  issue: 'Problema',
} as const

export const LOG_KIND_LABEL: Record<string, string> = {
  permission: 'Permissão',
  profile: 'Perfil',
  access: 'Acesso',
  view: 'Visualização',
  download: 'Download',
  note: 'Nota',
  decision: 'Decisão',
  publication: 'Publicação',
  update: 'Atualização',
  upload: 'Envio',
  export: 'Exportação',
  request: 'Pedido',
  payment: 'Pagamento',
  file: 'Arquivamento',
  schedule: 'Cronograma',
}

/** ISO 19650 naming, as the "Como ler os códigos" dialog explains it. */
export const CODE_FIELDS: { field: string; example: string; meaning: string }[] = [
  { field: 'Originador', example: 'LIM', meaning: 'quem produziu: LIM = Limeira, REQ = o cliente' },
  {
    field: 'Volume',
    example: 'T1',
    meaning: 'torre/bloco; IE = área externa; ZZ = vários; XX = não se aplica',
  },
  {
    field: 'Nível',
    example: '02',
    meaning: 'pavimento; TE = térreo, FD = fundação, CO = cobertura',
  },
  {
    field: 'Tipo',
    example: 'DR',
    meaning: 'M3 modelo, DR prancha, MD memorial, MC memória, QT quantitativo, RL relatório…',
  },
  {
    field: 'Disciplina',
    example: 'EST',
    meaning: 'ARQ, EST, HID, ELE; CRD = coordenação; GER = geral',
  },
  {
    field: 'Número',
    example: '0103',
    meaning: 'sequencial; nas pranchas, a faixa indica o conteúdo',
  },
]

export const CODE_STATES: { name: string; meaning: string }[] = [
  {
    name: 'Em andamento',
    meaning:
      'trabalho interno da equipe. Não aparece aqui: você só vê o que foi verificado e autorizado pela Limeira.',
  },
  { name: 'Compartilhado', meaning: 'revisões P01, P02…, ainda em desenvolvimento.' },
  {
    name: 'Publicado',
    meaning: 'revisões C01, C02…, depois da aprovação. Pranchas publicadas para a obra levam A2.',
  },
  { name: 'Arquivado', meaning: 'AR: revisão substituída, mantida só para consulta e histórico.' },
]
