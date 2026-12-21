import { useAction } from '@composables/action.composable'
import { requestPasswordReset } from '@services/auth.service'
import { isValidEmail } from '@utils/format.utils'
import { useForm } from 'vee-validate'
import { ref } from 'vue'

/** Asks for a password link. The outcome never says whether the e-mail has an account (spec SEG-06). */
export function useForgotPasswordForm() {
  const isSent = ref(false)

  const { defineField, handleSubmit, errors } = useForm<{ email: string }>({
    initialValues: { email: '' },
    validationSchema: {
      email: (value: unknown) =>
        (typeof value === 'string' && isValidEmail(value)) || 'Digite um e-mail válido.',
    },
  })
  const [email] = defineField('email')

  const request = useAction(
    async (address: string) => {
      await requestPasswordReset(address)
      isSent.value = true
    },
    { toastError: false },
  )

  const submit = handleSubmit((values) => request.run(values.email))

  return {
    email,
    errors,
    submit,
    isSent,
    isPending: request.isPending,
    errorMessage: request.errorMessage,
  }
}
