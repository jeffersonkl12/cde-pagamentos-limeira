import { http } from '@boot/http.boot'
import type { ApiClient, CreateClientBody, UpdateClientBody } from '@typings/register.types'
import { fetchAllPages } from './pagination.service'

const clientPath = (id: string): string => `/clients/${encodeURIComponent(id)}`

/** The version travels in `If-Match`, so an edit never overwrites someone else's (spec 8.2). */
const ifMatch = (version: number) => ({ headers: { 'If-Match': String(version) } })

export function fetchClients(): Promise<ApiClient[]> {
  return fetchAllPages<ApiClient>('/clients')
}

export async function fetchClient(id: string): Promise<ApiClient> {
  const { data } = await http.get<ApiClient>(clientPath(id))
  return data
}

/** The company and its first master are registered together; the api sends the invitation. */
export async function createClient(body: CreateClientBody): Promise<ApiClient> {
  const { data } = await http.post<ApiClient>('/clients', body)
  return data
}

export async function updateClient(
  id: string,
  version: number,
  body: UpdateClientBody,
): Promise<ApiClient> {
  const { data } = await http.patch<ApiClient>(clientPath(id), body, ifMatch(version))
  return data
}
