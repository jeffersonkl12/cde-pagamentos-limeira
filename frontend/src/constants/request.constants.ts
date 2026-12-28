import type { Discipline } from '@constants/phase.constants'

/** Options of the "new proposal request" steps. The wording is what a lay client understands. */

export const WORK_KINDS = [
  'Prédio residencial',
  'Prédio comercial ou corporativo',
  'Uso misto (moradia e comércio)',
  'Hotel ou flat',
  'Galpão ou indústria',
  'Outro',
]

export const PARKING_OPTIONS = ['Subsolo', 'No térreo', 'Em andares da torre', 'Ainda não sei']

export const STANDARD_OPTIONS = [
  { value: 'Econômico', hint: 'Acabamentos simples, foco em custo' },
  { value: 'Médio', hint: 'Bom equilíbrio entre custo e conforto' },
  { value: 'Alto', hint: 'Acabamentos e áreas de lazer sofisticados' },
]

export const LEISURE_ITEMS = [
  'Piscina',
  'Academia',
  'Salão de festas',
  'Playground',
  'Coworking',
  'Churrasqueira',
]

export const INSTALLATION_ITEMS = [
  'Elevadores',
  'Gerador',
  'Ar-condicionado central',
  'Energia solar',
  'Reuso de água',
  'Automação predial',
]

export const DEMOLITION_OPTIONS = ['Total', 'Parcial', 'Não se aplica']

export const TIMING_OPTIONS = [
  'Quero começar o quanto antes',
  'Em até 3 meses',
  'Em 3 a 6 meses',
  'Ainda estou avaliando',
]

export const DISCIPLINE_CHOICES: {
  value: Discipline
  label: string
  hint: string
  locked?: boolean
}[] = [
  { value: 'ARQ', label: 'Arquitetura', hint: 'Sempre incluída: é a base de tudo', locked: true },
  { value: 'EST', label: 'Estrutura', hint: 'Fundação, pilares, vigas e lajes' },
  { value: 'HID', label: 'Água e esgoto', hint: 'Instalações hidráulicas e sanitárias' },
  { value: 'ELE', label: 'Energia e SPDA', hint: 'Instalações elétricas e para-raios' },
]

export const REQUEST_STEPS = [
  { key: 'work', label: 'A obra' },
  { key: 'land', label: 'O terreno' },
  { key: 'scope', label: 'O que contratar' },
  { key: 'timing', label: 'Prazo' },
  { key: 'review', label: 'Revisão' },
] as const

/** The types the api takes as a file of a request. */
export const REQUEST_FILE_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
  'txt',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'zip',
  'dwg',
  'dxf',
  'ifc',
]
