/** The `?next=` of a sign-in, only when it is a path of the portal itself. */
export function toSafePath(next: unknown): string {
  return typeof next === 'string' && next.startsWith('/') ? next : '/'
}
