/** The answers of a proposal request: reading, checking and wording them. */

import type { Discipline } from '@constants/phase.constants'
import {
  ADDRESS_MIN_LENGTH,
  BUILDING_PLANS,
  DEFAULT_ITEMS,
  DISCIPLINE_CHOICES,
  LAND_OWNERSHIP_OPTIONS,
  PARKING,
  type RequestStepKey,
  WORK_KINDS,
} from '@constants/request.constants'
import type { RequestAnswers, RequestSummaryRow } from '@typings/request.types'
import { formatArea } from '@utils/format.utils'

export function emptyAnswers(): RequestAnswers {
  return {
    name: '',
    kind: '',
    landOwnership: '',
    address: '',
    mapsLink: '',
    region: '',
    parking: '',
    basements: null,
    floors: null,
    units: null,
    bedrooms: [],
    standard: '',
    items: [],
    installations: [],
    landAreaM2: null,
    landAreaMinM2: null,
    landAreaMaxM2: null,
    existingBuilding: '',
    buildingKind: '',
    buildingPlan: '',
    goal: '',
    timing: '',
    notes: '',
    files: [],
  }
}

// ---------- Reading what the api kept ----------

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const positive = (value: unknown): number | null =>
  typeof value === 'number' && value > 0 ? value : null

const textList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

/** The api keeps the answers as free JSON, so every field is checked before it is shown. */
export function readAnswers(answers: Record<string, unknown>): RequestAnswers {
  return {
    name: text(answers.name),
    kind: text(answers.kind),
    landOwnership:
      LAND_OWNERSHIP_OPTIONS.find((item) => item.value === answers.landOwnership)?.value ?? '',
    address: text(answers.address),
    mapsLink: text(answers.mapsLink),
    region: text(answers.region),
    parking: text(answers.parking),
    basements: positive(answers.basements),
    floors: positive(answers.floors),
    units: positive(answers.units),
    bedrooms: textList(answers.bedrooms),
    standard: text(answers.standard),
    items: textList(answers.items),
    installations: textList(answers.installations),
    landAreaM2: positive(answers.landAreaM2),
    landAreaMinM2: positive(answers.landAreaMinM2),
    landAreaMaxM2: positive(answers.landAreaMaxM2),
    existingBuilding:
      answers.existingBuilding === 'yes' || answers.existingBuilding === 'no'
        ? answers.existingBuilding
        : '',
    buildingKind: text(answers.buildingKind),
    buildingPlan: text(answers.buildingPlan),
    goal: text(answers.goal),
    timing: text(answers.timing),
    notes: text(answers.notes),
    files: textList(answers.files),
  }
}

// ---------- What applies to these answers ----------

export const workKind = (answers: RequestAnswers) =>
  WORK_KINDS.find((item) => item.value === answers.kind)

export const offeredItems = (answers: RequestAnswers): string[] =>
  workKind(answers)?.items ?? DEFAULT_ITEMS

export const hasLand = (answers: RequestAnswers): boolean =>
  answers.landOwnership === 'own' || answers.landOwnership === 'negotiating'

export const placeOf = (answers: RequestAnswers): string =>
  answers.landOwnership === 'search' ? answers.region || answers.address : answers.address

/** Only an address of the web is kept as a link. */
export const mapsHref = (value: string): string => (/^https?:\/\/\S+$/i.test(value) ? value : '')

/**
 * The questions change with earlier answers; what no longer applies is left out, so
 * nothing answered and then abandoned reaches Limeira.
 */
export function applicableAnswers(answers: RequestAnswers): RequestAnswers {
  const kind = workKind(answers)
  const land = hasLand(answers)
  const search = answers.landOwnership === 'search'
  const built = land && answers.existingBuilding === 'yes'
  const offered = offeredItems(answers)
  return {
    ...answers,
    address: land ? answers.address : '',
    mapsLink: land ? mapsHref(answers.mapsLink) : '',
    region: search ? answers.region : '',
    basements: answers.parking === PARKING.basement ? answers.basements : null,
    units: kind?.units ? answers.units : null,
    bedrooms: kind?.hasBedrooms ? answers.bedrooms : [],
    items: answers.items.filter((item) => offered.includes(item)),
    landAreaM2: land ? answers.landAreaM2 : null,
    landAreaMinM2: search ? answers.landAreaMinM2 : null,
    landAreaMaxM2: search ? answers.landAreaMaxM2 : null,
    existingBuilding: land ? answers.existingBuilding : '',
    buildingKind: built ? answers.buildingKind : '',
    buildingPlan: built ? answers.buildingPlan : '',
  }
}

// ---------- Checking a step ----------

function placeProblem(answers: RequestAnswers): string {
  if (!answers.landOwnership) return 'Diga se o terreno já é de vocês.'
  if (answers.landOwnership === 'search') {
    return answers.region.trim() ? '' : 'Informe o bairro ou a região onde procuram.'
  }
  return answers.address.trim().length < ADDRESS_MIN_LENGTH
    ? 'Informe o endereço completo: rua, número, bairro e cidade.'
    : ''
}

function programProblem(answers: RequestAnswers): string {
  if (!answers.parking) return 'Diga se vai ter estacionamento.'
  if (answers.parking === PARKING.basement && !answers.basements) return 'Diga quantos subsolos.'
  return answers.floors ? '' : 'Diga quantos pavimentos, mesmo que aproximado.'
}

function rangeProblem({ landAreaMinM2, landAreaMaxM2 }: RequestAnswers): string {
  if (!landAreaMinM2 || !landAreaMaxM2) return 'Informe o tamanho mínimo e o máximo do terreno.'
  return landAreaMaxM2 < landAreaMinM2 ? 'O tamanho máximo precisa ser maior que o mínimo.' : ''
}

function landProblem(answers: RequestAnswers): string {
  if (answers.landOwnership === 'search') return rangeProblem(answers)
  if (!answers.landAreaM2) return 'Informe a área do terreno.'
  if (!answers.existingBuilding) return 'Diga se já existe edificação no terreno.'
  return answers.existingBuilding === 'yes' && !answers.buildingKind
    ? 'Diga que tipo de edificação existe no terreno.'
    : ''
}

function scopeProblem(answers: RequestAnswers, disciplines: Discipline[]): string {
  if (disciplines.length === 0) return 'Marque ao menos uma disciplina.'
  return answers.goal ? '' : 'Escolha o objetivo do projeto agora.'
}

const STEP_PROBLEMS: Record<
  RequestStepKey,
  (answers: RequestAnswers, disciplines: Discipline[]) => string
> = {
  kind: (answers) => (answers.kind ? '' : 'Escolha o tipo de empreendimento.'),
  place: placeProblem,
  program: programProblem,
  land: landProblem,
  scope: scopeProblem,
  timing: () => '',
  review: () => '',
}

/** What is missing to leave a step; empty when nothing is. */
export function stepProblem(
  step: RequestStepKey,
  answers: RequestAnswers,
  disciplines: Discipline[],
): string {
  return STEP_PROBLEMS[step](answers, disciplines)
}

// ---------- Wording ----------

const count = (value: number, one: string, many: string): string =>
  `${value} ${value === 1 ? one : many}`

/** "a, b e c" */
function listInWords(parts: string[]): string {
  const filled = parts.filter(Boolean)
  return filled.length > 1
    ? `${filled.slice(0, -1).join(', ')} e ${filled.at(-1)}`
    : (filled[0] ?? '')
}

const lowerFirst = (value: string): string => value.charAt(0).toLowerCase() + value.slice(1)

export function requestName(answers: RequestAnswers): string {
  if (answers.name) return answers.name
  if (!answers.kind) return 'Novo empreendimento'
  const [region] = answers.region.split(/,| ou /)
  return answers.landOwnership === 'search' && region ? `${answers.kind} — ${region}` : answers.kind
}

function parkingText(answers: RequestAnswers): string {
  if (!answers.parking) return ''
  if (answers.parking === PARKING.none) return 'sem estacionamento'
  if (answers.parking === PARKING.basement) {
    return `garagem em ${count(answers.basements ?? 1, 'subsolo', 'subsolos')}`
  }
  if (answers.parking === PARKING.building) return 'estacionamento em edifício-garagem'
  return `estacionamento ${answers.parking.toLowerCase()}`
}

function unitsText(answers: RequestAnswers): string {
  const kind = workKind(answers)
  if (!answers.units || !kind?.units) return ''
  return `${kind.isHouse ? '' : 'cerca de '}${answers.units} ${kind.units.word}`
}

function bedroomsText({ bedrooms }: RequestAnswers): string {
  const sizes = bedrooms
    .filter((item) => item !== 'Studio')
    .map((item) => (item === '4+' ? '4 ou mais' : item))
  const word = sizes.length === 1 && sizes[0] === '1' ? 'dormitório' : 'dormitórios'
  return [
    bedrooms.includes('Studio') ? 'studios' : '',
    sizes.length > 0 ? `unidades de ${listInWords(sizes)} ${word}` : '',
  ]
    .filter(Boolean)
    .join(' e ')
}

function buildingText(answers: RequestAnswers): string {
  if (!hasLand(answers) || !answers.existingBuilding) return ''
  if (answers.existingBuilding === 'no') return 'sem edificação'
  const plan = BUILDING_PLANS.find((item) => item.value === answers.buildingPlan)?.summary ?? ''
  return `com ${answers.buildingKind.toLowerCase() || 'edificação'} existente${plan}`
}

function rangeText({ landAreaMinM2, landAreaMaxM2 }: RequestAnswers): string {
  return landAreaMinM2 && landAreaMaxM2
    ? `de ${formatArea(landAreaMinM2)} a ${formatArea(landAreaMaxM2)}`
    : ''
}

const floorsText = ({ floors }: RequestAnswers): string =>
  floors ? count(floors, 'pavimento', 'pavimentos') : ''

const disciplineNames = (disciplines: Discipline[]): string[] =>
  DISCIPLINE_CHOICES.filter((item) => disciplines.includes(item.value)).map((item) => item.label)

/** The lines of "Seu pedido", in the order of the steps; an unanswered one comes empty. */
export function summaryRows(
  answers: RequestAnswers,
  disciplines: Discipline[],
  fileCount: number,
): RequestSummaryRow[] {
  const ownership = LAND_OWNERSHIP_OPTIONS.find((item) => item.value === answers.landOwnership)
  const names = disciplineNames(disciplines).join(', ')
  const size =
    answers.landOwnership === 'search'
      ? rangeText(answers)
      : answers.landAreaM2
        ? formatArea(answers.landAreaM2)
        : ''
  const joined = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
  return [
    { step: 0, label: 'Empreendimento', value: joined([answers.kind, answers.name]) },
    { step: 1, label: 'Terreno', value: joined([ownership?.short, placeOf(answers)]) },
    {
      step: 2,
      label: 'Programa',
      value: joined([
        floorsText(answers),
        parkingText(answers),
        unitsText(answers),
        bedroomsText(answers),
        answers.standard ? `padrão ${answers.standard.toLowerCase()}` : '',
      ]),
    },
    { step: 2, label: 'Itens', value: [...answers.items, ...answers.installations].join(', ') },
    { step: 3, label: 'Área e ocupação', value: joined([size, buildingText(answers)]) },
    {
      step: 4,
      label: 'Escopo',
      value: names
        ? joined([names, answers.goal ? `objetivo: ${answers.goal.toLowerCase()}` : ''])
        : '',
    },
    {
      step: 5,
      label: 'Prazo',
      value: joined([
        answers.timing,
        fileCount > 0 ? count(fileCount, 'anexo', 'anexos') : undefined,
      ]),
    },
  ]
}

function landSentence(answers: RequestAnswers): string {
  if (answers.landOwnership === 'search') {
    const wanted = [answers.region, rangeText(answers)].filter(Boolean).join(', ')
    return `terreno ainda em busca${wanted ? ` (${wanted})` : ''}`
  }
  const owned = answers.landOwnership === 'own' ? 'próprio' : 'em negociação'
  const area = answers.landAreaM2 ? ` de ${formatArea(answers.landAreaM2)}` : ''
  const place = answers.address ? ` em ${answers.address}` : ''
  const building = answers.existingBuilding === 'yes' ? `, ${buildingText(answers)}` : ''
  return `terreno ${owned}${area}${place}${building}`
}

/** The whole request in one sentence, for the review and for who reads it. */
export function requestSentence(answers: RequestAnswers, disciplines: Discipline[]): string {
  const items = answers.items.map(lowerFirst)
  const shown = items.length > 4 ? [...items.slice(0, 3), `mais ${items.length - 3} itens`] : items
  const kind = answers.name ? `${answers.name}: ${answers.kind.toLowerCase()}` : answers.kind
  const floors = floorsText(answers)
  const parking = parkingText(answers)
  const building = [
    `${kind}${floors ? ` de ${floors}` : ''}`,
    parking,
    shown.length > 0 ? `com ${listInWords(shown)}` : '',
  ]
    .filter(Boolean)
    .join(', ')
  const scope = listInWords(disciplineNames(disciplines).map(lowerFirst))
  const goal = answers.goal ? `, com objetivo de ${lowerFirst(answers.goal)}` : ''
  return `${building}; ${landSentence(answers)}. Projetos de ${scope}${goal}.`
}
