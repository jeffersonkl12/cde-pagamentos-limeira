import { FREE_EMAIL_DOMAINS, NEW_MASTER } from '@constants/client.constants'
import type {
  ClientEditValues,
  CompanyValues,
  FormProblem,
  NewClientValues,
  PersonValues,
} from '@typings/client-form.types'
import type { ApiClient, ApiUser } from '@typings/register.types'
import { isValidCnpj, normalizeCnpj } from '@utils/cnpj.utils'
import { isValidEmail, listPt } from '@utils/format.utils'

const DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/

export const normalizeDomain = (value: string): string =>
  value.trim().replace(/^@/, '').toLowerCase()

/** The domain of an e-mail, to suggest it while the person types. */
export const domainOfEmail = (email: string): string => email.split('@')[1]?.toLowerCase() ?? ''

export const trimPerson = (person: PersonValues) => ({
  name: person.name.trim(),
  email: person.email.trim().toLowerCase(),
  phone: person.phone.trim() || undefined,
})

const problem = (field: FormProblem['field'], message: string): FormProblem => ({ field, message })

/** What the company data must satisfy, on registration and on edit (spec RN-CAD-02). */
function companyProblem(values: CompanyValues, others: ApiClient[]): FormProblem | null {
  const domain = normalizeDomain(values.emailDomain)
  if (values.legalName.trim().length < 3) return problem('legalName', 'Digite a razão social.')
  if (values.tradeName.trim().length < 2) return problem('tradeName', 'Informe o nome fantasia.')
  if (!values.city.trim()) return problem('city', 'Informe a cidade.')
  if (!DOMAIN_PATTERN.test(domain)) {
    return problem(
      'emailDomain',
      'Informe o domínio do e-mail da empresa, como construtora.com.br.',
    )
  }
  if (FREE_EMAIL_DOMAINS.has(domain)) {
    return problem(
      'emailDomain',
      `@${domain} é um e-mail gratuito e não serve como domínio da empresa: qualquer pessoa com uma conta @${domain} conseguiria entrar. Use o domínio próprio da empresa.`,
    )
  }
  if (others.some((client) => client.emailDomain.toLowerCase() === domain)) {
    return problem('emailDomain', `O domínio @${domain} já é de outro cliente.`)
  }
  return null
}

function masterProblem(
  person: PersonValues,
  domain: string,
  missingName: string,
  invalidEmail: string,
): FormProblem | null {
  const { name, email } = trimPerson(person)
  if (!name) return problem('masterName', missingName)
  if (!isValidEmail(email)) return problem('masterEmail', invalidEmail)
  if (!email.endsWith(`@${domain}`)) {
    return problem('masterEmail', `O e-mail do Master precisa ser do domínio @${domain}.`)
  }
  return null
}

export function newClientProblem(
  values: NewClientValues,
  clients: ApiClient[],
): FormProblem | null {
  const cnpj = normalizeCnpj(values.cnpj)
  if (!isValidCnpj(cnpj)) return problem('cnpj', 'CNPJ inválido. Confira os 14 caracteres.')
  if (clients.some((client) => normalizeCnpj(client.cnpj) === cnpj)) {
    return problem('cnpj', 'Já existe um cliente com esse CNPJ.')
  }
  return (
    companyProblem(values, clients) ??
    masterProblem(
      values.master,
      normalizeDomain(values.emailDomain),
      'Informe o nome do Master da empresa.',
      'Informe um e-mail válido para o Master.',
    )
  )
}

/** The company must always keep a master: the new one comes before the old one leaves. */
export function clientEditProblem(
  values: ClientEditValues,
  otherClients: ApiClient[],
  people: ApiUser[],
): FormProblem | null {
  const company = companyProblem(values, otherClients)
  if (company) return company
  if (values.newMaster === NEW_MASTER.person) {
    const invalid = masterProblem(
      values.person,
      normalizeDomain(values.emailDomain),
      'Informe o nome do novo Master.',
      'Informe um e-mail válido para o novo Master.',
    )
    if (invalid) return invalid
  }
  const staying = people.filter(
    (person) => person.role === 'master' && person.active && !values.removedIds.includes(person.id),
  )
  if (staying.length === 0 && values.newMaster === NEW_MASTER.none) {
    return problem(
      null,
      'A empresa precisa de pelo menos um Master: escolha quem passa a ser Master antes de retirar o atual.',
    )
  }
  return null
}

/** What the api can still refuse that the portal cannot check by itself. */
export function refusedProblem(fields: string[]): FormProblem | null {
  if (fields.includes('cnpj')) return problem('cnpj', 'Já existe um cliente com esse CNPJ.')
  if (fields.includes('emailDomain')) {
    return problem('emailDomain', 'Esse domínio já é de outro cliente.')
  }
  if (fields.includes('email') || fields.includes('master.email')) {
    return problem('masterEmail', 'Esse e-mail já tem acesso à plataforma.')
  }
  return null
}

export function editSummary(changes: {
  dataChanged: boolean
  promoted: string | null
  invited: string | null
  removed: string[]
}): string {
  const parts = [
    changes.dataChanged ? 'Cadastro atualizado' : '',
    changes.promoted ? `${changes.promoted} agora é Master` : '',
    changes.invited ? `convite enviado a ${changes.invited}` : '',
    changes.removed.length > 0 ? `acesso retirado de ${listPt(changes.removed)}` : '',
  ].filter(Boolean)
  return parts.length > 0 ? `${parts.join('; ')}.` : 'Nada mudou.'
}
