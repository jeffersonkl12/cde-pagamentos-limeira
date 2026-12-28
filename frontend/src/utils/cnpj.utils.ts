const ROOT_LENGTH = 12
const CNPJ_PATTERN = /^[0-9A-Z]{12}\d{2}$/

/** Upper case, only letters and digits: the numeric and the alphanumeric CNPJ. */
export function normalizeCnpj(value: string): string {
  return value.toUpperCase().replace(/[^0-9A-Z]/g, '')
}

function checkDigit(base: string): number {
  let weight = 2
  let sum = 0
  for (let index = base.length - 1; index >= 0; index -= 1) {
    sum += (base.charCodeAt(index) - 48) * weight
    weight = weight === 9 ? 2 : weight + 1
  }
  const rest = sum % 11
  return rest < 2 ? 0 : 11 - rest
}

export function isValidCnpj(value: string): boolean {
  const cnpj = normalizeCnpj(value)
  if (!CNPJ_PATTERN.test(cnpj) || new Set(cnpj).size === 1) return false
  const root = cnpj.slice(0, ROOT_LENGTH)
  const first = checkDigit(root)
  return cnpj.slice(ROOT_LENGTH) === `${first}${checkDigit(`${root}${first}`)}`
}

/** "12ABC34501DE35" → "12.ABC.345/01DE-35", also while it is still being typed. */
export function maskCnpj(value: string): string {
  const cnpj = normalizeCnpj(value).slice(0, 14)
  const parts = [
    ['', cnpj.slice(0, 2)],
    ['.', cnpj.slice(2, 5)],
    ['.', cnpj.slice(5, 8)],
    ['/', cnpj.slice(8, 12)],
    ['-', cnpj.slice(12)],
  ]
  return parts.map(([separator, part]) => (part ? `${separator}${part}` : '')).join('')
}
