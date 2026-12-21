import { CSRF_HEADER, DEFAULT_API_BASE_URL, HTTP_TIMEOUT_MS } from '@constants/http.constants'
import { getErrorCode } from '@services/error.service'
import axios from 'axios'

// Not a Vue plugin: services import this instance directly.
// The session cookie travels by itself because the api is on the same origin.
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL,
  timeout: HTTP_TIMEOUT_MS,
  headers: CSRF_HEADER,
})

let sessionExpiredHandler: (() => void) | null = null

/** Registered by the boot step that knows the router: importing it here would be a cycle. */
export function onSessionExpired(handler: () => void): void {
  sessionExpiredHandler = handler
}

http.interceptors.response.use(undefined, (error: unknown) => {
  if (getErrorCode(error) === 'unauthenticated') sessionExpiredHandler?.()
  return Promise.reject(error)
})
