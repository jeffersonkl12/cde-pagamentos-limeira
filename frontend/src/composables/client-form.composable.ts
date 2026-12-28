import { useResource } from '@composables/resource.composable'
import { createClient, fetchClients } from '@services/client.service'
import {
  domainOfEmail,
  newClientProblem,
  normalizeDomain,
  refusedProblem,
  trimPerson,
} from '@services/client-rules.service'
import { getErrorMessage, getRefusedFields } from '@services/error.service'
import type { FormProblem, NewClientValues } from '@typings/client-form.types'
import type { ApiClient } from '@typings/register.types'
import { isValidCnpj, maskCnpj, normalizeCnpj } from '@utils/cnpj.utils'
import { computed, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

export interface RegisteredClient {
  tradeName: string
  legalName: string
  emailDomain: string
  masterName: string
  masterEmail: string
}

const noClients: ApiClient[] = []

const emptyValues = (): NewClientValues => ({
  cnpj: '',
  legalName: '',
  tradeName: '',
  city: '',
  emailDomain: '',
  master: { name: '', email: '', phone: '' },
})

/** The "new client" form: the company and its first master, registered in one go. */
export function useClientForm() {
  const { data: clients } = useResource(fetchClients, noClients)

  const values = reactive(emptyValues())
  const problem = ref<FormProblem | null>(null)
  const registered = ref<RegisteredClient | null>(null)
  const isSaving = ref(false)
  /** Until the person types the domain, it follows the master's e-mail. */
  const isDomainTouched = ref(false)

  const cnpjState = computed<'empty' | 'invalid' | 'valid'>(() => {
    if (normalizeCnpj(values.cnpj).length < 14) return 'empty'
    return isValidCnpj(values.cnpj) ? 'valid' : 'invalid'
  })

  watch(
    () => values.cnpj,
    (typed) => {
      values.cnpj = maskCnpj(typed)
    },
  )
  watch(
    () => values.master.email,
    (email) => {
      const domain = domainOfEmail(email)
      if (!isDomainTouched.value && domain) values.emailDomain = domain
    },
  )
  watch(values, () => {
    problem.value = null
  })

  function typeDomain(domain: string): void {
    isDomainTouched.value = true
    values.emailDomain = domain
  }

  async function submit(): Promise<void> {
    problem.value = newClientProblem(values, clients.value)
    if (problem.value) return
    const master = trimPerson(values.master)
    const emailDomain = normalizeDomain(values.emailDomain)
    isSaving.value = true
    try {
      const client = await createClient({
        cnpj: normalizeCnpj(values.cnpj),
        legalName: values.legalName.trim(),
        tradeName: values.tradeName.trim(),
        city: values.city.trim(),
        emailDomain,
        master,
      })
      registered.value = {
        tradeName: client.tradeName,
        legalName: client.legalName,
        emailDomain: client.emailDomain,
        masterName: master.name,
        masterEmail: master.email,
      }
      toast.success(`${client.tradeName} cadastrada. O convite vai para ${master.email}.`)
    } catch (error) {
      problem.value = refusedProblem(getRefusedFields(error)) ?? {
        field: null,
        message: getErrorMessage(error),
      }
    } finally {
      isSaving.value = false
    }
  }

  function startAnother(): void {
    Object.assign(values, emptyValues())
    isDomainTouched.value = false
    registered.value = null
    problem.value = null
  }

  return { values, cnpjState, problem, registered, isSaving, typeDomain, submit, startAnother }
}
