import { useAction } from '@composables/action.composable'
import { useAuth } from '@composables/auth.composable'
import { useForm } from 'vee-validate'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const MIN_PASSWORD_LENGTH = 10

interface PasswordValues {
  password: string
  confirmation: string
}

/** The invitation link carries the token: `/definir-senha?token=…`. */
export function useSetPasswordForm() {
  const route = useRoute()
  const router = useRouter()
  const { completeInvitation } = useAuth()

  const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))

  const { defineField, handleSubmit, errors } = useForm<PasswordValues>({
    initialValues: { password: '', confirmation: '' },
    validationSchema: {
      password: (value: unknown) =>
        (typeof value === 'string' && value.length >= MIN_PASSWORD_LENGTH) ||
        `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      confirmation: (value: unknown, context: { form: Record<string, unknown> }) =>
        value === context.form.password || 'As senhas não são iguais.',
    },
  })
  const [password] = defineField('password')
  const [confirmation] = defineField('confirmation')

  const save = useAction(
    async (values: PasswordValues) => {
      await completeInvitation(token.value, values.password)
      await router.push({ name: 'home' })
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
    isPending: save.isPending,
    errorMessage: save.errorMessage,
    minLength: MIN_PASSWORD_LENGTH,
  }
}
