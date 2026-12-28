export const HTTP_TIMEOUT_MS = 15_000

// Same origin as the portal: Traefik (production) and the Vite dev server forward this prefix to the api.
export const DEFAULT_API_BASE_URL = '/api/v1'

// Every write must carry this header, or the api rejects it as CSRF (spec SEG-04).
export const CSRF_HEADER = { 'X-CDE': '1' } as const

/** A file may take minutes to go up: no time limit (the server limits the size). */
export const UPLOAD_TIMEOUT_MS = 0
