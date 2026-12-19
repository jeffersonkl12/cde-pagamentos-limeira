import { CSRF_HEADER, DEFAULT_API_BASE_URL, HTTP_TIMEOUT_MS } from '@constants/http.constants'
import axios from 'axios'

// Not a Vue plugin: services import this instance directly.
// The session cookie travels by itself because the api is on the same origin.
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL,
  timeout: HTTP_TIMEOUT_MS,
  headers: CSRF_HEADER,
})
