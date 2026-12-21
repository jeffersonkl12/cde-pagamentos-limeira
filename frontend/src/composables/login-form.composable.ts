import { useAction } from '@composables/action.composable'
import { useAuth } from '@composables/auth.composable'
import { isValidEmail } from '@utils/format.utils'
import { useForm } from 'vee-validate'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

interface LoginValues {
  email: string
  password: string
}

export function useLoginForm() {
  const router = useRouter()
  const route = useRoute()
  const { signIn } = useAuth()
  /** Set when the password was right and the second factor is still due. */
  const challenge = ref<string | null>(null)

  const { defineField, handleSubmit, errors, resetField } = useForm<LoginValues>({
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
      const pending = await signIn(values)
      if (pending) {
        challenge.value = pending.challenge
        return
      }
      await goNext()
    },
    { toastError: false },
  )

  const submit = handleSubmit((values) => login.run(values))

  function restart(): void {
    challenge.value = null
    resetField('password')
  }

  return {
    email,
    password,
    errors,
    submit,
    challenge,
    goNext,
    restart,
    isPending: login.isPending,
    errorMessage: login.errorMessage,
  }
}
