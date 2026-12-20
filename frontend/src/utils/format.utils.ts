/** Formats integer cents as Brazilian reais. */
export function formatCents(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatArea(areaM2: number): string {
  return `${areaM2.toLocaleString('pt-BR')} m²`
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`
}

export function getInitials(name: string): string {
  const words = name
    .replace(/^(eng|arq)\.\s*/i, '')
    .split(' ')
    .filter(Boolean)
  const first = words[0]?.[0] ?? ''
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : ''
  return (first + last).toUpperCase()
}

export function getFirstName(name: string): string {
  return name.replace(/^(eng|arq)\.\s*/i, '').split(' ')[0] ?? name
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function removeAccents(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** Case- and accent-insensitive "contains". */
export function matchesText(haystack: string, query: string): boolean {
  return removeAccents(haystack.toLowerCase()).includes(removeAccents(query.trim().toLowerCase()))
}

export function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

/** "12345678000199" → "12.345.678/0001-99" (shows what was typed when it is not 14 digits). */
export function formatCnpj(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 14) return value
  return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
}
