/** Authenticator apps show the digits in two groups; the api takes them without the space. */
export function compactCode(value: string): string {
  return value.replace(/\s/g, '')
}
