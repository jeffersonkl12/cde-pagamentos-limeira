import { useResource } from '@composables/resource.composable'
import { ROLE_LABEL } from '@constants/access.constants'
import { NEW_MASTER } from '@constants/client.constants'
import { fetchClient, fetchClients } from '@services/client.service'
import { saveClientChanges } from '@services/client-edit.service'
import { clientEditProblem, refusedProblem } from '@services/client-rules.service'
import { getErrorCode, getErrorMessage, getRefusedFields } from '@services/error.service'
import { fetchClientPeople } from '@services/people.service'
import type { ClientEditValues, FormProblem } from '@typings/client-form.types'
import type { ApiClient, ApiUser } from '@typings/register.types'
import { maskCnpj } from '@utils/cnpj.utils'
import { computed, nextTick, type Ref, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

interface EditData {
  client: ApiClient | null
  people: ApiUser[]
  otherClients: ApiClient[]
}

const noData: EditData = { client: null, people: [], otherClients: [] }

async function fetchEditData(clientId: string): Promise<EditData> {
  const [client, people, clients] = await Promise.all([
    fetchClient(clientId),
    fetchClientPeople(clientId),
    fetchClients(),
  ])
  return { client, people, otherClients: clients.filter((item) => item.id !== clientId) }
}

/** The company data of one client, and who its master is. */
export function useClientEdit(clientId: Ref<string>) {
  const router = useRouter()
  const { data, isFirstLoad, errorMessage, reload } = useResource(
    () => fetchEditData(clientId.value),
    noData,
    [clientId],
  )

  const values = reactive<ClientEditValues>({
    legalName: '',
    tradeName: '',
    city: '',
    emailDomain: '',
    removedIds: [],
    newMaster: NEW_MASTER.none,
    existingId: '',
    person: { name: '', email: '', phone: '' },
  })
  const problem = ref<FormProblem | null>(null)
  const isSaving = ref(false)

  const active = computed(() => data.value.people.filter((person) => person.active))
  const masters = computed(() => active.value.filter((person) => person.role === 'master'))
  const others = computed(() =>
    active.value
      .filter((person) => person.role !== 'master')
      .map((person) => ({
        id: person.id,
        label: `${person.name} — ${ROLE_LABEL.client[person.role] ?? person.role}`,
      })),
  )

  watch(data, ({ client }) => {
    if (!client) return
    values.legalName = client.legalName
    values.tradeName = client.tradeName
    values.city = client.city ?? ''
    values.emailDomain = client.emailDomain
    values.removedIds = []
    values.newMaster = NEW_MASTER.none
    values.existingId = others.value[0]?.id ?? ''
    values.person = { name: '', email: '', phone: '' }
  })
  watch(values, () => {
    problem.value = null
  })

  function setRemoved(personId: string, removed: boolean): void {
    values.removedIds = removed
      ? [...values.removedIds, personId]
      : values.removedIds.filter((id) => id !== personId)
  }

  async function submit(): Promise<void> {
    const { client, people, otherClients } = data.value
    if (!client) return
    problem.value = clientEditProblem(values, otherClients, people)
    if (problem.value) return
    isSaving.value = true
    let writes = 0
    try {
      const changes = {
        values,
        client,
        people: active.value,
        onWrite: () => {
          writes += 1
        },
      }
      toast.success(await saveClientChanges(changes))
      await router.push({ name: 'clients' })
    } catch (error) {
      // Part of the changes is saved, or someone else edited: show what is there now.
      if (writes > 0 || getErrorCode(error) === 'version_conflict') {
        await reload()
        await nextTick()
      }
      problem.value = refusedProblem(getRefusedFields(error)) ?? {
        field: null,
        message: getErrorMessage(error),
      }
    } finally {
      isSaving.value = false
    }
  }

  const company = computed(() => {
    const client = data.value.client
    return client ? { name: client.tradeName, cnpj: maskCnpj(client.cnpj) } : null
  })

  return {
    company,
    masters,
    others,
    values,
    problem,
    isSaving,
    setRemoved,
    submit,
    isFirstLoad,
    errorMessage,
    reload,
  }
}
