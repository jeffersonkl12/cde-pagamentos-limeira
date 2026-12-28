/** Options of the "new proposal request" steps, with the wording of the client's prototype. */
import type { Discipline } from '@constants/phase.constants'
import type { LandOwnership } from '@typings/request.types'

export interface WorkKind {
  value: string
  hint: string
  /** Path of a 32×32 line drawing. */
  icon: string
  /** What "O que mais vai ter?" offers. */
  items: string[]
  /** How this kind of building is counted; absent when it is not. */
  units?: { question: string; word: string; example: string }
  hasBedrooms?: boolean
  /** A house has a known number of suites, so it is not said as "about". */
  isHouse?: boolean
}

const RESIDENTIAL_ITEMS = [
  'Piscina',
  'Rooftop',
  'Lavanderia coletiva',
  'Churrasqueira',
  'Espaço gourmet',
  'Salão de festas',
  'Academia',
  'Playground',
  'Coworking',
  'Pet place',
  'Bicicletário',
  'Sauna',
]

const APARTMENT_UNITS = {
  question: 'Quantas unidades, mais ou menos?',
  word: 'unidades',
  example: '40',
}

const OTHER_ITEMS = [
  'Piscina',
  'Rooftop',
  'Lavanderia',
  'Churrasqueira',
  'Academia',
  'Salão de festas',
]

const ICON = {
  residential: 'M8 28V6h12v22M20 12h6v16M4 28h24M12 10h4M12 14h4M12 18h4M12 22h4',
  house: 'M5 15L16 6l11 9M8 13v15h16V13M13 28v-7h6v7',
  corporate: 'M6 28V8l10-4v24M16 10h10v18M4 28h24M10 12h2M10 16h2M10 20h2M20 14h2M20 18h2M20 22h2',
  mixed: 'M7 28V10h18v18M4 28h24M7 20h18M11 14h3M18 14h3M11 24h3M18 24h3',
  hotel: 'M5 26V10M5 20h22v6M5 16h8a3 3 0 0 1 3 3v1M16 16h7a4 4 0 0 1 4 4',
  warehouse: 'M4 28V13l12-6 12 6v15M9 28v-9h14v9M9 23h14',
  other:
    'M7.4 16a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M14.4 16a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M21.4 16a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0',
  stalled: 'M6 28V10h10v18M16 16h8v12M4 28h24M9 14h4M9 19h4M19 20h2M20 6v4M18 8h4',
}

export const WORK_KINDS: WorkKind[] = [
  {
    value: 'Residencial multifamiliar',
    hint: 'Edifício de apartamentos',
    icon: ICON.residential,
    items: RESIDENTIAL_ITEMS,
    units: APARTMENT_UNITS,
    hasBedrooms: true,
  },
  {
    value: 'Casa de alto padrão',
    hint: 'Residência unifamiliar',
    icon: ICON.house,
    items: [
      'Piscina',
      'Churrasqueira',
      'Espaço gourmet',
      'Terraço ou rooftop',
      'Elevador',
      'Lavanderia',
      'Sauna',
      'Home theater',
      'Edícula',
    ],
    units: { question: 'Quantas suítes?', word: 'suítes', example: '4' },
    isHouse: true,
  },
  {
    value: 'Comercial ou corporativo',
    hint: 'Escritórios, lojas, clínicas',
    icon: ICON.corporate,
    items: [
      'Rooftop',
      'Auditório',
      'Restaurante ou café',
      'Academia',
      'Bicicletário com vestiário',
      'Lojas no térreo',
      'Heliponto',
    ],
  },
  {
    value: 'Uso misto',
    hint: 'Residencial com comércio',
    icon: ICON.mixed,
    items: [...RESIDENTIAL_ITEMS, 'Lojas no térreo'],
    units: APARTMENT_UNITS,
    hasBedrooms: true,
  },
  {
    value: 'Hotelaria',
    hint: 'Hotel, flat, pousada',
    icon: ICON.hotel,
    items: [
      'Piscina',
      'Rooftop',
      'Restaurante',
      'Academia',
      'Spa',
      'Salão de eventos',
      'Lavanderia',
    ],
    units: { question: 'Quantos quartos, mais ou menos?', word: 'quartos', example: '120' },
  },
  {
    value: 'Galpão ou logística',
    hint: 'Indústria, centro de distribuição',
    icon: ICON.warehouse,
    items: [
      'Mezanino de escritórios',
      'Docas',
      'Ponte rolante',
      'Pé-direito acima de 12 m',
      'Câmara fria',
      'Refeitório e vestiários',
    ],
  },
  { value: 'Outro', hint: 'Conte nos detalhes', icon: ICON.other, items: OTHER_ITEMS },
]

/** Items offered before a kind is known, or for one this list no longer has. */
export const DEFAULT_ITEMS = OTHER_ITEMS

export const LAND_OWNERSHIP_OPTIONS: { value: LandOwnership; label: string; short: string }[] = [
  { value: 'own', label: 'Sim, já é nosso', short: 'Já é nosso' },
  { value: 'negotiating', label: 'Está em negociação', short: 'Em negociação' },
  { value: 'search', label: 'Ainda estamos procurando', short: 'Procurando' },
]

export const PARKING = {
  basement: 'Em subsolo',
  ground: 'No térreo',
  building: 'Edifício-garagem',
  open: 'Descoberto',
  none: 'Não terá',
} as const

export const PARKING_OPTIONS: string[] = Object.values(PARKING)

export const BEDROOM_OPTIONS = [
  { value: 'Studio', label: 'Studio' },
  { value: '1', label: '1 dormitório' },
  { value: '2', label: '2 dormitórios' },
  { value: '3', label: '3 dormitórios' },
  { value: '4+', label: '4 ou mais' },
]

export const STANDARD_OPTIONS = ['Médio', 'Alto', 'Luxo']

export const INSTALLATION_OPTIONS = [
  'Gerador',
  'Energia solar',
  'Carregador de carro elétrico',
  'Reuso de água da chuva',
  'Aquecimento a gás central',
]

export const EXISTING_BUILDING_OPTIONS = [
  { value: 'no', label: 'Não, está vazio' },
  { value: 'yes', label: 'Sim, existe' },
] as const

export const BUILDING_KINDS = [
  { value: 'Casa', hint: 'Uma ou mais residências', icon: ICON.house },
  { value: 'Edifício residencial', hint: 'Prédio de apartamentos', icon: ICON.residential },
  { value: 'Comercial ou escritórios', hint: 'Lojas, salas, clínica', icon: ICON.corporate },
  { value: 'Galpão ou indústria', hint: 'Depósito, fábrica, oficina', icon: ICON.warehouse },
  { value: 'Obra parada', hint: 'Estrutura inacabada', icon: ICON.stalled },
  { value: 'Outro', hint: 'Conte nos detalhes', icon: ICON.other },
]

/** The plan for the existing building, and how the summary words it. */
export const BUILDING_PLANS = [
  { value: 'Demolir', summary: ', a demolir' },
  { value: 'Reformar ou ampliar', summary: ', a reformar ou ampliar' },
  { value: 'Aproveitar parte', summary: ', aproveitando parte' },
  { value: 'Ainda não sabemos', summary: ', destino a definir' },
]

export const DISCIPLINE_CHOICES: { value: Discipline; label: string }[] = [
  { value: 'ARQ', label: 'Arquitetura' },
  { value: 'EST', label: 'Estrutura e fundações' },
  { value: 'HID', label: 'Água e esgoto' },
  { value: 'ELE', label: 'Energia e SPDA' },
]

export const GOAL_OPTIONS = [
  'Estudo de viabilidade',
  'Captação de clientes e investidores',
  'Desenvolvimento imediato de projetos',
]

export const TIMING_OPTIONS = ['O quanto antes', 'Nos próximos 3 meses', 'Sem data definida']

export const REQUEST_STEPS = [
  {
    key: 'kind',
    label: 'O empreendimento',
    title: 'Que tipo de empreendimento vocês querem projetar?',
    subtitle: 'Escolha o que mais se aproxima. Os detalhes vêm depois.',
  },
  {
    key: 'place',
    label: 'Onde fica',
    title: 'Onde fica o terreno?',
    subtitle: 'Com o local, a Limeira confere o que a legislação permite.',
  },
  {
    key: 'program',
    label: 'Como vai ser',
    title: 'Como vai ser o empreendimento?',
    subtitle: 'Só o que vocês já sabem. O que ainda estiver em aberto, a gente define junto.',
  },
  {
    key: 'land',
    label: 'O terreno',
    title: 'Como é o terreno hoje?',
    subtitle: 'A área e o que existe nele hoje mudam o escopo da proposta.',
  },
  {
    key: 'scope',
    label: 'O que vamos fazer',
    title: 'Do que vocês precisam?',
    subtitle: 'Já marcamos as quatro disciplinas que a Limeira entrega. Tire o que não precisar.',
  },
  {
    key: 'timing',
    label: 'Prazo e detalhes',
    title: 'Para quando?',
    subtitle: 'Tudo aqui é opcional, mas ajuda a proposta a sair mais certeira.',
  },
  {
    key: 'review',
    label: 'Revisão',
    title: 'Confira e envie',
    subtitle: 'A Limeira responde com a proposta em até 2 dias úteis.',
  },
] as const

export type RequestStepKey = (typeof REQUEST_STEPS)[number]['key']

/** While the land is being searched for, the fourth step asks about a size range. */
export const SEARCH_LAND_STEP = {
  title: 'Que tamanho de terreno vocês procuram?',
  subtitle: 'Uma faixa já ajuda a dimensionar a proposta.',
}

export const ADDRESS_MIN_LENGTH = 10

/** The types a request takes as a file, the same list the file picker offers. */
export const REQUEST_FILE_EXTENSIONS = [
  'pdf',
  'dwg',
  'dxf',
  'ifc',
  'zip',
  'jpg',
  'jpeg',
  'png',
  'xlsx',
  'docx',
  'kmz',
]
