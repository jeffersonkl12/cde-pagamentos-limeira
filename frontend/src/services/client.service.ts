import { ApiError } from '@services/error.service'
import { clone, day, wait } from '@services/mocks/clock.mock'
import { db } from '@services/mocks/db.mock'
import type { Client, ClientInput } from '@typings/people.types'
import { newId } from '@utils/format.utils'

/** `GET /clients` (Limeira side). */
export async function fetchClients(): Promise<Client[]> {
  await wait()
  return clone(db.clients)
}

/** `GET /clients/{id}`. */
export async function fetchClient(clientId: string): Promise<Client> {
  await wait(120)
  const client = db.clients.find((item) => item.id === clientId)
  if (!client) throw new ApiError('not_found', 'Cliente não encontrado.')
  return clone(client)
}

/** `POST /clients`. */
export async function createClient(input: ClientInput): Promise<Client> {
  await wait()
  if (db.clients.some((item) => item.cnpj === input.cnpj)) {
    throw new ApiError('duplicate_cnpj', 'Já existe um cliente com este CNPJ.')
  }
  const client: Client = { ...input, id: newId('c'), since: day(0), active: true }
  db.clients.push(client)
  return clone(client)
}

/** `PATCH /clients/{id}`. */
export async function updateClient(clientId: string, input: ClientInput): Promise<Client> {
  await wait()
  const client = db.clients.find((item) => item.id === clientId)
  if (!client) throw new ApiError('not_found', 'Cliente não encontrado.')
  Object.assign(client, input)
  return clone(client)
}

export function isValidCnpj(value: string): boolean {
  return value.replace(/\D/g, '').length === 14
}

/** Mock of the public CNPJ lookup used by the register form. */
export async function lookupCnpj(
  cnpj: string,
): Promise<Pick<ClientInput, 'legalName' | 'tradeName' | 'city'>> {
  await wait(500)
  if (!isValidCnpj(cnpj)) throw new ApiError('invalid_cnpj', 'Digite um CNPJ com 14 números.')
  return {
    legalName: 'Nova Empresa de Construções Ltda.',
    tradeName: 'Nova Empresa',
    city: 'Rio de Janeiro, RJ',
  }
}
