import { APP_CODE_PATTERN } from '@constants/auth.constants'

/** Authenticator apps show the digits in two groups; the api takes them without the space. */
export function compactCode(value: string): string {
  return value.replace(/\s/g, '')
}

/** Validation rule of a field that takes a code of the authenticator app. */
export function checkAppCode(value: unknown): true | string {
  const isCode = typeof value === 'string' && APP_CODE_PATTERN.test(compactCode(value))
  return isCode || 'Digite os 6 números do aplicativo.'
}
