import type { Discipline, Phase } from '@constants/phase.constants'
import type {
  PhaseAdjustments,
  Revision,
  RevisionItem,
  Sheet,
  SheetSet,
} from '@typings/phase.types'
import type { LogEntry, Project, ProjectStage, Replanning } from '@typings/project.types'
import { day } from './clock.mock'
import { CLIENT_ANA, CLIENT_LAGOA } from './people.mock'

/** What the mock keeps for each phase of each project (the API derives the rest). */
export interface PhaseState {
  approvedAt: string | null
  approvedBy: string | null
  approvalDueOn: string | null
  adjustments: PhaseAdjustments | null
  revisions: Revision[]
  sets: SheetSet[]
  finalFiles: { name: string; sizeMb: number }[]
}

const RESPONSIBLES: Record<Discipline, string> = {
  ARQ: 'Arq. Marina Lopes',
  EST: 'Eng. Pedro Leonardo',
  HID: 'Eng. Rafael Souza',
  ELE: 'Eng. Carla Nunes',
}

function stages(offsets: [number, number, number | null, number | null][]): ProjectStage[] {
  const phases: Phase[] = ['preliminary', 'conceptual', 'basic', 'executive', 'delivery']
  return phases.map((phase, index) => {
    const [start, end, realStart, realEnd] = offsets[index] ?? [0, 0, null, null]
    return {
      phase,
      startOn: day(start),
      endOn: day(end),
      realStartOn: realStart === null ? null : day(realStart),
      realEndOn: realEnd === null ? null : day(realEnd),
    }
  })
}

export const projects: Project[] = [
  {
    id: '2612',
    clientId: CLIENT_ANA,
    clientName: 'Construtora Exemplo',
    proposalId: 'PROP-2026-019',
    worksite: 'Edifício Corporativo Alvorada',
    location: 'Botafogo, RJ',
    plan: 'Full',
    areaM2: 1400,
    startOn: day(-136),
    valueCents: 36400000,
    coordLimeira: { id: 's-rafael', name: 'Eng. Rafael Souza' },
    coordClient: { id: 'u-carlos', name: 'Carlos Mendes' },
    assignments: [{ userId: 'u-carlos', role: 'coord' }],
    responsibles: RESPONSIBLES,
    cancelled: false,
    archived: false,
    stages: stages([
      [-136, -112, -136, -113],
      [-109, -77, -110, -77],
      [-74, -42, -74, -42],
      [-39, 21, -37, null],
      [24, 44, null, null],
    ]),
    phases: [],
    thumbnailUrl: null,
  },
  {
    id: '2615',
    clientId: CLIENT_ANA,
    clientName: 'Construtora Exemplo',
    proposalId: 'PROP-2026-022',
    worksite: 'Residencial Jardim Oceânico',
    location: 'Barra da Tijuca, RJ',
    plan: 'Full',
    areaM2: 2200,
    startOn: day(-67),
    valueCents: 57200000,
    coordLimeira: { id: 's-pedro', name: 'Eng. Pedro Leonardo' },
    coordClient: { id: 'u-ana', name: 'Ana Costa' },
    assignments: [
      { userId: 'u-ana', role: 'coord' },
      { userId: 'u-carlos', role: 'ver' },
      { userId: 'u-julia', role: 'ver' },
    ],
    responsibles: RESPONSIBLES,
    cancelled: false,
    archived: false,
    stages: stages([
      [-67, -43, -67, -38],
      [-40, -3, -37, null],
      [0, 32, null, null],
      [35, 82, null, null],
      [85, 96, null, null],
    ]),
    phases: [],
    thumbnailUrl: null,
  },
  {
    id: '2620',
    clientId: CLIENT_LAGOA,
    clientName: 'Lagoa Incorporadora',
    proposalId: 'PROP-2026-024',
    worksite: 'Residencial Mirante da Lagoa',
    location: 'Lagoa, RJ',
    plan: 'Full',
    areaM2: 1650,
    startOn: day(-11),
    valueCents: 41800000,
    coordLimeira: { id: 's-pedro', name: 'Eng. Pedro Leonardo' },
    coordClient: { id: 'u-marcelo', name: 'Marcelo Duarte' },
    assignments: [{ userId: 'u-marcelo', role: 'coord' }],
    responsibles: RESPONSIBLES,
    cancelled: false,
    archived: false,
    stages: stages([
      [-11, 13, -11, null],
      [16, 55, null, null],
      [58, 97, null, null],
      [100, 153, null, null],
      [156, 167, null, null],
    ]),
    phases: [],
    thumbnailUrl: null,
  },
]

// ---------- Revisions and sheets ----------

function facades(): RevisionItem[] {
  return [
    ['N', 'Norte'],
    ['S', 'Sul'],
    ['L', 'Leste'],
    ['O', 'Oeste'],
  ].map(([art, name], index) => ({
    code: `LIM-T1-ZZ-IM-ARQ-000${index + 1}`,
    name: `Fachada ${name}`,
    kind: 'facade',
    art: art ?? '',
    viewed: false,
  }))
}

function layouts(): RevisionItem[] {
  return [
    ['TE', 'Térreo'],
    ['01', 'Pavimento tipo (1º ao 4º)'],
    ['CO', 'Cobertura'],
  ].map(([art, name], index) => ({
    code: `LIM-T1-${art}-IM-ARQ-010${index + 1}`,
    name: `Layout — ${name}`,
    kind: 'layout',
    art: art ?? '',
    viewed: false,
  }))
}

function modelFiles(disciplines: Discipline[]): Revision['files'] {
  return disciplines.map((discipline) => ({
    discipline,
    name: `modelo-${discipline.toLowerCase()}.ifc`,
    sizeMb: discipline === 'ARQ' ? 38 : 21,
  }))
}

function revision(base: Partial<Revision> & Pick<Revision, 'code' | 'sharedOn'>): Revision {
  return {
    state: 'shared',
    forApproval: true,
    originCode: null,
    archived: false,
    items: [],
    files: [],
    ...base,
  }
}

function sheet(discipline: Discipline, code: string, title: string): Sheet {
  return { code, title, discipline }
}

const emptyState = (): PhaseState => ({
  approvedAt: null,
  approvedBy: null,
  approvalDueOn: null,
  adjustments: null,
  revisions: [],
  sets: [],
  finalFiles: [],
})

export const phaseStates: Record<string, Partial<Record<Phase, PhaseState>>> = {
  '2612': {
    preliminary: {
      ...emptyState(),
      approvedAt: day(-112),
      revisions: [
        revision({ code: 'C01', sharedOn: day(-112), state: 'published', forApproval: false }),
      ],
    },
    conceptual: {
      ...emptyState(),
      approvedAt: day(-77),
      approvedBy: 'Carlos Mendes',
      revisions: [
        revision({
          code: 'P01',
          sharedOn: day(-100),
          archived: true,
          items: facades().concat(layouts()),
          files: modelFiles(['ARQ']),
        }),
        revision({
          code: 'P02',
          sharedOn: day(-85),
          archived: true,
          items: facades().concat(layouts()),
          files: modelFiles(['ARQ']),
        }),
        revision({
          code: 'C01',
          sharedOn: day(-77),
          state: 'published',
          forApproval: false,
          originCode: 'P02',
          items: facades().concat(layouts()),
          files: modelFiles(['ARQ']),
        }),
      ],
    },
    basic: {
      ...emptyState(),
      approvedAt: day(-41),
      approvedBy: 'Carlos Mendes',
      revisions: [
        revision({
          code: 'P03',
          sharedOn: day(-60),
          archived: true,
          files: modelFiles(['ARQ', 'EST']),
        }),
        revision({
          code: 'P04',
          sharedOn: day(-45),
          archived: true,
          files: modelFiles(['ARQ', 'EST']),
        }),
        revision({
          code: 'C02',
          sharedOn: day(-41),
          state: 'published',
          forApproval: false,
          originCode: 'P04',
          files: modelFiles(['ARQ', 'EST', 'HID', 'ELE']),
          items: [
            {
              code: 'LIM-ZZ-ZZ-QT-CRD-0001',
              name: 'Planilha de quantitativos',
              kind: 'quantities',
              art: 'QT',
              viewed: true,
            },
          ],
        }),
      ],
    },
    executive: {
      ...emptyState(),
      sets: [
        {
          discipline: 'ARQ',
          rev: 'P01',
          state: 'S3',
          issuedOn: day(-10),
          responsibleName: 'Arq. Marina Lopes',
          viewed: true,
          sheets: [
            sheet('ARQ', 'LIM-T1-01-DR-ARQ-0101', 'Planta baixa — térreo'),
            sheet('ARQ', 'LIM-T1-02-DR-ARQ-0102', 'Planta baixa — tipo'),
            sheet('ARQ', 'LIM-T1-ZZ-DR-ARQ-0201', 'Cortes e elevações'),
          ],
        },
        {
          discipline: 'EST',
          rev: 'P02',
          state: 'S3',
          issuedOn: day(-8),
          responsibleName: 'Eng. Pedro Leonardo',
          viewed: false,
          sheets: [
            sheet('EST', 'LIM-T1-01-DR-EST-0101', 'Formas — térreo'),
            sheet('EST', 'LIM-T1-02-DR-EST-0103', 'Formas — tipo (2º ao 5º)'),
            sheet('EST', 'LIM-T1-ZZ-DR-EST-0201', 'Armaduras dos pilares'),
          ],
        },
      ],
    },
  },
  '2615': {
    preliminary: {
      ...emptyState(),
      approvedAt: day(-37),
      revisions: [
        revision({ code: 'C01', sharedOn: day(-37), state: 'published', forApproval: false }),
      ],
    },
    conceptual: {
      ...emptyState(),
      approvalDueOn: day(3),
      revisions: [
        revision({
          code: 'P01',
          sharedOn: day(-22),
          archived: true,
          items: facades().concat(layouts()),
          files: modelFiles(['ARQ', 'EST']),
        }),
        revision({
          code: 'P02',
          sharedOn: day(-8),
          items: facades()
            .map((item, index) => ({ ...item, viewed: index === 0 }))
            .concat(layouts()),
          files: modelFiles(['ARQ', 'EST']),
        }),
      ],
    },
  },
  '2620': {
    preliminary: { ...emptyState() },
  },
}

// ---------- Replanning, log ----------

export const replannings: Replanning[] = [
  {
    id: 'rp-1',
    projectId: '2615',
    status: 'proposed',
    reason: 'A revisão do conceitual precisou de mais uma rodada de ajustes no recuo frontal.',
    proposedAt: day(-2),
    decisionDueOn: day(3),
    endBefore: day(96),
    endAfter: day(132),
    asksAcknowledgement: true,
    answer: '',
  },
]

function log(
  id: string,
  offset: number,
  kind: LogEntry['kind'],
  text: string,
  actor: string,
): LogEntry {
  return { id, at: day(offset), kind, text, actor }
}

export const logs: Record<string, LogEntry[]> = {
  '2612': [
    log(
      'l1',
      -8,
      'publication',
      'Pranchas de estrutura publicadas na revisão P02.',
      'Eng. Pedro Leonardo',
    ),
    log(
      'l2',
      -10,
      'publication',
      'Pranchas de arquitetura publicadas na revisão P01.',
      'Arq. Marina Lopes',
    ),
    log(
      'l3',
      -41,
      'decision',
      'Projeto básico aprovado por Carlos Mendes. Versão C02 publicada.',
      'Carlos Mendes',
    ),
    log('l4', -136, 'start', 'Início do projeto.', 'Eng. Pedro Leonardo'),
  ],
  '2615': [
    log(
      'l5',
      -8,
      'publication',
      'Modelo na revisão P02, layout dos pavimentos e fachadas enviados para sua aprovação.',
      'Arq. Marina Lopes',
    ),
    log(
      'l6',
      -2,
      'schedule',
      'A Limeira propôs uma nova data de entrega final.',
      'Eng. Pedro Leonardo',
    ),
    log(
      'l7',
      -37,
      'decision',
      'Estudo preliminar concluído: documentos de base publicados (C01).',
      'Eng. Pedro Leonardo',
    ),
    log('l8', -67, 'start', 'Início do projeto.', 'Eng. Pedro Leonardo'),
  ],
  '2620': [
    log(
      'l9',
      -1,
      'note',
      'Arquivos do levantamento topográfico enviados e aguardando conferência da Limeira.',
      'Marcelo Duarte',
    ),
    log('l10', -11, 'start', 'Início do projeto.', 'Eng. Pedro Leonardo'),
  ],
}
