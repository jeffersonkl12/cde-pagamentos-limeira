import { useAction } from '@composables/action.composable'
import { createClient, isValidCnpj, lookupCnpj } from '@services/client.service'
import { useForm } from 'vee-validate'
import { useRouter } from 'vue-router'

interface ClientValues {
  cnpj: string
  legalName: string
  tradeName: string
  city: string
  emailDomain: string
}

const required = (message: string) => (value: unknown) =>
  (typeof value === 'string' && value.trim().length > 0) || message

/** The "new client" form, with the CNPJ lookup that fills in the company data. */
export function useClientForm() {
  const router = useRouter()
  const { defineField, handleSubmit, errors, setValues, values } = useForm<ClientValues>({
    initialValues: { cnpj: '', legalName: '', tradeName: '', city: '', emailDomain: '' },
    validationSchema: {
      cnpj: (value: unknown) =>
        (typeof value === 'string' && isValidCnpj(value)) || 'Digite um CNPJ com 14 números.',
      legalName: required('Informe a razão social.'),
      tradeName: required('Informe o nome fantasia.'),
      city: required('Informe a cidade.'),
      emailDomain: (value: unknown) =>
        (typeof value === 'string' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(value.trim())) ||
        'Use só o domínio, como empresa.com.br.',
    },
  })
  const [cnpj] = defineField('cnpj')
  const [legalName] = defineField('legalName')
  const [tradeName] = defineField('tradeName')
  const [city] = defineField('city')
  const [emailDomain] = defineField('emailDomain')

  const lookup = useAction(
    async () => {
      const found = await lookupCnpj(values.cnpj)
      setValues(found)
    },
    { success: 'Dados encontrados. Confira antes de salvar.', toastError: false },
  )

  const save = useAction(
    async (input: ClientValues) => {
      const client = await createClient({
        ...input,
        emailDomain: input.emailDomain.trim().toLowerCase(),
      })
      await router.push(`/clientes/${client.id}`)
    },
    { success: 'Cliente cadastrado.', toastError: false },
  )
  const submit = handleSubmit((input) => save.run(input))

  return {
    cnpj,
    legalName,
    tradeName,
    city,
    emailDomain,
    errors,
    submit,
    lookup: lookup.run,
    isLooking: lookup.isPending,
    lookupError: lookup.errorMessage,
    isSaving: save.isPending,
    saveError: save.errorMessage,
  }
}
