import type { DocumentCategory } from '@constants/status.constants'
import type { ProjectDocument } from '@typings/document.types'
import type { Note } from '@typings/note.types'
import type { Notice } from '@typings/notice.types'
import { day, moment } from './clock.mock'
import { CLIENT_ANA, CLIENT_LAGOA } from './people.mock'

/** A note as stored: the server adds `actions` for whoever is reading. */
export type NoteRecord = Omit<Note, 'actions'> & { projectId: string }

function noteRecord(
  base: Partial<NoteRecord> &
    Pick<
      NoteRecord,
      'id' | 'projectId' | 'kind' | 'title' | 'body' | 'authorName' | 'phase' | 'status' | 'turn'
    >,
): NoteRecord {
  return {
    code: base.id,
    createdAt: day(-5),
    fromLimeira: false,
    revisionCode: null,
    sheetCode: null,
    sheetTitle: null,
    requestedAt: null,
    addressedInRevision: null,
    closedAt: null,
    deadline: null,
    replies: [],
    ...base,
  }
}

export const notes: NoteRecord[] = [
  noteRecord({
    id: '2612-0001',
    projectId: '2612',
    kind: 'question',
    title: 'Altura livre sob a viga do acesso da garagem',
    body: 'A viga sobre o acesso parece baixa. Qual será a altura livre da passagem?',
    authorName: 'Carlos Mendes',
    createdAt: day(-44),
    phase: 'basic',
    revisionCode: 'P04',
    status: 'closed',
    turn: 'none',
    closedAt: day(-42),
    replies: [
      {
        ord: 1,
        authorName: 'Eng. Pedro Leonardo',
        at: day(-43),
        side: 'limeira',
        text: 'A V112 tem 70 cm de altura. A passagem fica com 2,30 m livres, como previsto no programa.',
      },
    ],
  }),
  noteRecord({
    id: '2612-0002',
    projectId: '2612',
    kind: 'question',
    title: 'Rebaixo de laje nos banheiros do tipo',
    body: 'Os banheiros do pavimento tipo terão rebaixo para o box? Não encontrei a cota na prancha.',
    authorName: 'Carlos Mendes',
    createdAt: day(-4),
    phase: 'executive',
    revisionCode: 'P02',
    sheetCode: 'LIM-T1-02-DR-EST-0103',
    sheetTitle: 'Formas — tipo (2º ao 5º)',
    status: 'open',
    turn: 'limeira',
    deadline: day(1),
  }),
  noteRecord({
    id: '2615-0001',
    projectId: '2615',
    kind: 'issue',
    title: 'Varanda do 2º pavimento avançando sobre o recuo frontal',
    body: 'Pelo Plano Diretor, o recuo frontal é de 5 m. A varanda parece ultrapassar esse limite.',
    authorName: 'Ana Costa',
    createdAt: day(-21),
    phase: 'conceptual',
    revisionCode: 'P01',
    status: 'addressed',
    turn: 'client',
    requestedAt: day(-19),
    addressedInRevision: 'P02',
    replies: [
      {
        ord: 1,
        authorName: 'Arq. Marina Lopes',
        at: day(-8),
        side: 'limeira',
        text: 'Varanda recuada 40 cm na revisão P02; o balanço agora respeita o recuo frontal de 5 m.',
      },
    ],
  }),
  noteRecord({
    id: '2615-0002',
    projectId: '2615',
    kind: 'issue',
    title: 'Pilar no meio da vaga de garagem',
    body: 'Este pilar parece cair no meio de uma vaga. Dá para deslocá-lo para a divisa entre vagas?',
    authorName: 'Ana Costa',
    createdAt: day(-3),
    phase: 'conceptual',
    revisionCode: 'P02',
    status: 'open',
    turn: 'limeira',
    deadline: day(0),
  }),
]

// ---------- Documents ----------

function document(
  projectId: string,
  base: Partial<ProjectDocument> & Pick<ProjectDocument, 'code' | 'name' | 'group' | 'side'>,
): ProjectDocument {
  return {
    id: `${projectId}-${base.code}`,
    category: null,
    rev: 'C01',
    pending: null,
    deliveredOn: day(-30),
    author: null,
    review: null,
    reviewDueOn: null,
    returnReason: '',
    files: [{ name: `${base.code}.pdf`, version: 1, uploadedAt: day(-30), sizeMb: 2 }],
    ...base,
  }
}

function lim(
  projectId: string,
  code: string,
  name: string,
  author: string,
  registration: string,
  category: DocumentCategory | null = null,
  group: ProjectDocument['group'] = 'preliminary',
  offset = -100,
): ProjectDocument {
  return document(projectId, {
    code,
    name,
    group,
    side: 'limeira',
    category,
    deliveredOn: day(offset),
    author: { name: author, registration },
  })
}

const MARINA = ['Arq. Marina Lopes', 'CAU A123456-7'] as const
const PEDRO = ['Eng. Pedro Leonardo', 'CREA-RJ 2012345678'] as const

function baseDocuments(projectId: string, offset: number): ProjectDocument[] {
  return [
    lim(
      projectId,
      'LIM-XX-XX-BR-CRD-0001',
      'Briefing do empreendimento',
      'Coordenação',
      '',
      null,
      'preliminary',
      offset,
    ),
    lim(
      projectId,
      'LIM-IE-XX-RL-ARQ-0001',
      'Parâmetros urbanísticos do lote — Plano Diretor',
      ...MARINA,
      null,
      'preliminary',
      offset,
    ),
    lim(
      projectId,
      'LIM-IE-XX-RL-ARQ-0002',
      'Exigências do Código de Obras e Edificações',
      ...MARINA,
      null,
      'preliminary',
      offset,
    ),
    lim(
      projectId,
      'LIM-IE-XX-RL-CRD-0001',
      'Consultas de viabilidade — água, esgoto, energia e gás',
      'Coordenação',
      '',
      null,
      'preliminary',
      offset,
    ),
    lim(
      projectId,
      'LIM-XX-XX-RQ-ARQ-0001',
      'Programa de necessidades',
      ...MARINA,
      null,
      'preliminary',
      offset,
    ),
  ]
}

function clientDocuments(projectId: string, offset: number): ProjectDocument[] {
  return [
    document(projectId, {
      code: 'REQ-IE-XX-DR-TOP-0001',
      name: 'Levantamento planialtimétrico cadastral',
      group: 'preliminary',
      side: 'client',
      deliveredOn: day(offset),
      review: 'approved',
      author: { name: 'Topografia Rio Ltda.', registration: '' },
    }),
    document(projectId, {
      code: 'REQ-IE-XX-RL-GEO-0001',
      name: 'Relatório de sondagens SPT (SP-01 a SP-03)',
      group: 'preliminary',
      side: 'client',
      deliveredOn: day(offset + 6),
      review: 'approved',
      author: { name: 'GeoSolo Investigações', registration: '' },
    }),
  ]
}

function complementary(projectId: string): ProjectDocument[] {
  return [
    lim(
      projectId,
      'LIM-XX-XX-PL-GER-0001',
      'Plano de execução do projeto',
      'Coordenação',
      '',
      'information_management',
      'complementary',
      -120,
    ),
    lim(
      projectId,
      'LIM-XX-XX-MT-GER-0001',
      'Matriz de responsabilidades',
      'Coordenação',
      '',
      'information_management',
      'complementary',
      -120,
    ),
    lim(
      projectId,
      'LIM-XX-XX-RT-ARQ-0001',
      'RRT — projeto de arquitetura',
      ...MARINA,
      'technical_responsibility',
      'complementary',
      -120,
    ),
    lim(
      projectId,
      'LIM-XX-XX-RT-EST-0001',
      'ART — projeto estrutural',
      ...PEDRO,
      'technical_responsibility',
      'complementary',
      -120,
    ),
    document(projectId, {
      code: 'LIM-XX-XX-MN-GER-0001',
      name: 'Manual de boas práticas de manutenção da edificação',
      group: 'complementary',
      side: 'limeira',
      category: 'user_manual',
      rev: null,
      deliveredOn: null,
      pending: 'Previsto para a entrega final',
      files: [],
    }),
  ]
}

export const documents: Record<string, ProjectDocument[]> = {
  '2612': [
    ...clientDocuments('2612', -130),
    ...baseDocuments('2612', -125),
    ...complementary('2612'),
    lim(
      '2612',
      'LIM-XX-XX-MC-EST-0001',
      'Memória de cálculo estrutural',
      ...PEDRO,
      'calculation_reports',
      'complementary',
      -45,
    ),
    lim(
      '2612',
      'LIM-XX-XX-MD-ARQ-0001',
      'Memorial descritivo de arquitetura',
      ...MARINA,
      'descriptive_memorials',
      'complementary',
      -45,
    ),
  ],
  '2615': [
    document('2615', {
      code: 'REQ-IE-XX-DR-TOP-0001',
      name: 'Levantamento planialtimétrico cadastral',
      group: 'preliminary',
      side: 'client',
      deliveredOn: day(-60),
      review: 'approved',
      author: { name: 'Topografia Rio Ltda.', registration: '' },
    }),
    document('2615', {
      code: 'REQ-IE-XX-DR-ARQ-0001',
      name: 'Projeto legal aprovado na prefeitura',
      group: 'preliminary',
      side: 'client',
      rev: 'P01',
      deliveredOn: day(-5),
      review: 'returned',
      returnReason: 'Falta a prancha de implantação com o quadro de áreas.',
      author: { name: 'Ana Costa', registration: '' },
    }),
    ...baseDocuments('2615', -45),
    ...complementary('2615').slice(0, 4),
  ],
  '2620': [
    document('2620', {
      code: 'REQ-IE-XX-DR-TOP-0001',
      name: 'Levantamento planialtimétrico cadastral',
      group: 'preliminary',
      side: 'client',
      rev: 'P01',
      deliveredOn: day(-4),
      review: 'pending',
      reviewDueOn: day(1),
      author: { name: 'Topografia Rio Ltda.', registration: '' },
    }),
    document('2620', {
      code: 'REQ-IE-XX-RL-GEO-0001',
      name: 'Relatório de sondagens SPT (SP-01 a SP-04)',
      group: 'preliminary',
      side: 'client',
      rev: 'P01',
      deliveredOn: day(-2),
      review: 'pending',
      reviewDueOn: day(3),
      author: { name: 'GeoSolo Investigações', registration: '' },
    }),
    document('2620', {
      code: 'LIM-IE-XX-RL-ARQ-0001',
      name: 'Parâmetros urbanísticos do lote — Plano Diretor',
      group: 'preliminary',
      side: 'limeira',
      rev: null,
      deliveredOn: null,
      pending: 'Em andamento na Limeira',
      files: [],
    }),
    document('2620', {
      code: 'LIM-XX-XX-BR-CRD-0001',
      name: 'Briefing do empreendimento',
      group: 'preliminary',
      side: 'limeira',
      rev: null,
      deliveredOn: null,
      pending: 'A Limeira envia no início do Estudo preliminar',
      files: [],
    }),
  ],
}

// ---------- Notices ----------

export interface NoticeRecord extends Notice {
  clientId: string | null
}

function notice(
  id: string,
  clientId: string | null,
  kind: Notice['kind'],
  title: string,
  body: string,
  offset: number,
  path: string,
  read = false,
): NoticeRecord {
  return { id, clientId, kind, title, body, createdAt: moment(offset, 10), read, path }
}

export const notices: NoticeRecord[] = [
  notice(
    'n1',
    CLIENT_ANA,
    'approval',
    'Projeto conceitual para aprovar',
    'A versão 2 do Residencial Jardim Oceânico espera a sua decisão.',
    -8,
    '/projetos/2615/etapas/conceptual',
  ),
  notice(
    'n2',
    CLIENT_ANA,
    'note',
    'Uma nota foi atendida',
    'A Limeira atendeu a nota "Varanda do 2º pavimento…". Confira e encerre.',
    -8,
    '/projetos/2615/notas',
  ),
  notice(
    'n3',
    CLIENT_ANA,
    'project',
    'Nova data de entrega proposta',
    'A Limeira propôs uma nova data de entrega final do Jardim Oceânico.',
    -2,
    '/projetos/2615/cronograma',
  ),
  notice(
    'n4',
    CLIENT_ANA,
    'document',
    'Documento devolvido',
    'O "Projeto legal aprovado na prefeitura" precisa ser enviado de novo.',
    -4,
    '/projetos/2615/documentos',
    true,
  ),
  notice(
    'n5',
    CLIENT_ANA,
    'proposal',
    'Proposta aguardando decisão',
    'A proposta do Residencial Vista Alegre vence em poucos dias.',
    -3,
    '/propostas/PROP-2026-031',
    true,
  ),
  notice(
    'n6',
    CLIENT_LAGOA,
    'proposal',
    'Contrato aguardando assinatura',
    'O contrato do Residencial Jardim Botânico está pronto para assinar.',
    -7,
    '/propostas/PROP-2026-030',
  ),
  notice(
    'n7',
    CLIENT_LAGOA,
    'document',
    'Arquivos em conferência',
    'A Limeira está conferindo o levantamento topográfico.',
    -4,
    '/projetos/2620/documentos',
    true,
  ),
  notice(
    'n8',
    null,
    'note',
    'Nota aguardando resposta',
    'Pilar no meio da vaga de garagem (Jardim Oceânico).',
    -3,
    '/projetos/2615/notas',
  ),
  notice(
    'n9',
    null,
    'note',
    'Pergunta sobre rebaixo de laje',
    'Carlos Mendes perguntou sobre as formas do pavimento tipo (Alvorada).',
    -4,
    '/projetos/2612/notas',
  ),
  notice(
    'n10',
    null,
    'proposal',
    'Novo pedido de proposta',
    'Lagoa Incorporadora pediu proposta para o Galpão Duque de Caxias.',
    -1,
    '/pedidos',
  ),
  notice(
    'n11',
    null,
    'document',
    'Arquivos do cliente para conferir',
    'Mirante da Lagoa: 2 documentos aguardam conferência.',
    -2,
    '/projetos/2620/documentos',
  ),
  notice(
    'n12',
    null,
    'proposal',
    'Contrato aguardando assinatura do cliente',
    'Jardim Botânico: o cliente ainda não assinou.',
    -1,
    '/propostas/PROP-2026-030',
    true,
  ),
]
