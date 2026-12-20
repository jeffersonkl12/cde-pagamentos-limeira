import { useAction } from '@composables/action.composable'
import { useAuth } from '@composables/auth.composable'
import { listDemoAccounts } from '@services/auth.service'
import { isValidEmail } from '@utils/format.utils'
import { useForm } from 'vee-validate'
import { useRoute, useRouter } from 'vue-router'

/** The password every demo profile accepts (mock phase only). */
const DEMO_PASSWORD = 'demonstracao'

interface LoginValues {
  email: string
  password: string
}

export function useLoginForm() {
  const router = useRouter()
  const route = useRoute()
  const { signIn } = useAuth()

  const { defineField, handleSubmit, errors } = useForm<LoginValues>({
    initialValues: { email: '', password: '' },
    validationSchema: {
      email: (value: unknown) =>
        (typeof value === 'string' && isValidEmail(value)) || 'Digite um e-mail válido.',
      password: (value: unknown) => Boolean(value) || 'Digite a sua senha.',
    },
  })
  const [email] = defineField('email')
  const [password] = defineField('password')

  async function goNext(): Promise<void> {
    const next = typeof route.query.next === 'string' ? route.query.next : '/'
    await router.push(next.startsWith('/') ? next : '/')
  }

  const login = useAction(
    async (values: LoginValues) => {
      await signIn(values)
      await goNext()
    },
    { toastError: false },
  )

  const submit = handleSubmit((values) => login.run(values))

  function signInAs(accountEmail: string): Promise<boolean> {
    return login.run({ email: accountEmail, password: DEMO_PASSWORD })
  }

  return {
    email,
    password,
    errors,
    submit,
    signInAs,
    isPending: login.isPending,
    errorMessage: login.errorMessage,
    demoAccounts: listDemoAccounts(),
  }
}
