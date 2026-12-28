const MS_PER_DAY = 86_400_000

/** Parses a `YYYY-MM-DD` date as a local date (never shifted by the time zone). */
export function parseIsoDate(iso: string): Date {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1)
}

export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function todayIso(): string {
  return toIsoDate(new Date())
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

/** Adds business days (Monday to Friday), counted from the next day. */
export function addBusinessDays(iso: string, days: number): string {
  const date = parseIsoDate(iso)
  let added = 0
  while (added < days) {
    date.setDate(date.getDate() + 1)
    const weekday = date.getDay()
    if (weekday !== 0 && weekday !== 6) added += 1
  }
  return toIsoDate(date)
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function diffDays(from: string, to: string): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / MS_PER_DAY)
}

export function isPast(iso: string): boolean {
  return iso < todayIso()
}

export function formatDate(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function formatDateShort(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

export function formatMonthYear(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
}

/** "março de 2024". */
export function formatMonthLongYear(iso: string): string {
  return parseIsoDate(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

export function formatDateTime(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** "vence hoje", "vence em 3 dias", "venceu há 2 dias". */
export function describeDeadline(iso: string): string {
  const days = diffDays(todayIso(), iso)
  if (days === 0) return 'vence hoje'
  if (days === 1) return 'vence amanhã'
  if (days > 1) return `vence em ${days} dias`
  if (days === -1) return 'venceu ontem'
  return `venceu há ${Math.abs(days)} dias`
}
