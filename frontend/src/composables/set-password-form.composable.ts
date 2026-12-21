import { useAction } from '@composables/action.composable'
import { useAuth } from '@composables/auth.composable'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@constants/auth.constants'
import { useForm } from 'vee-validate'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

interface PasswordValues {
  password: string
  confirmation: string
}

function checkPassword(value: unknown): true | string {
  const text = typeof value === 'string' ? value : ''
  if (text.length < PASSWORD_MIN_LENGTH) return `Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`
  if (text.length > PASSWORD_MAX_LENGTH) return `Use no máximo ${PASSWORD_MAX_LENGTH} caracteres.`
  return (/\p{L}/u.test(text) && /\d/.test(text)) || 'Use letras e números.'
}

/** The invitation link carries the token: `/definir-senha?token=…`. */
export function useSetPasswordForm() {
  const route = useRoute()
  const router = useRouter()
  const { completeInvitation } = useAuth()
  /** Set when the new password was saved and the second factor is still due. */
  const challenge = ref<string | null>(null)

  const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))

  const { defineField, handleSubmit, errors } = useForm<PasswordValues>({
    initialValues: { password: '', confirmation: '' },
    validationSchema: {
      password: checkPassword,
      confirmation: (value: unknown, context: { form: Record<string, unknown> }) =>
        value === context.form.password || 'As senhas não são iguais.',
    },
  })
  const [password] = defineField('password')
  const [confirmation] = defineField('confirmation')

  // `replace`, so that going back does not return to the used link.
  async function goHome(): Promise<void> {
    await router.replace({ name: 'home' })
  }

  // The invitation is used up once the password is saved, so starting over means the sign-in page.
  async function goToLogin(): Promise<void> {
    await router.replace({ name: 'login' })
  }

  const save = useAction(
    async (values: PasswordValues) => {
      const pending = await completeInvitation(token.value, values.password)
      if (pending) {
        challenge.value = pending.challenge
        return
      }
      await goHome()
    },
    { toastError: false },
  )

  const submit = handleSubmit((values) => save.run(values))

  return {
    token,
    password,
    confirmation,
    errors,
    submit,
    challenge,
    goHome,
    goToLogin,
    isPending: save.isPending,
    errorMessage: save.errorMessage,
    minLength: PASSWORD_MIN_LENGTH,
  }
}
