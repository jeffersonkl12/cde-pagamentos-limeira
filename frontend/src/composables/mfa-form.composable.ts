import { useAction } from '@composables/action.composable'
import { useAuth } from '@composables/auth.composable'
import { getErrorCode } from '@services/error.service'
import { useForm } from 'vee-validate'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

const APP_CODE_PATTERN = /^\d{6}$/

interface MfaHandlers {
  onVerified: () => void
  /** The challenge ran out: only a new sign-in gives another one. */
  onExpired: () => void
}

/** The second step of a sign-in: a code of the authenticator app, or a recovery code. */
export function useMfaForm(challenge: () => string, handlers: MfaHandlers) {
  const { completeMfa } = useAuth()
  const isRecovery = ref(false)

  // Authenticator apps show the digits in two groups; the api takes them without the space.
  const compact = (value: string): string => value.replace(/\s/g, '')

  const { defineField, handleSubmit, errors, resetForm } = useForm<{ code: string }>({
    initialValues: { code: '' },
    validationSchema: {
      code: (value: unknown) => {
        const text = typeof value === 'string' ? compact(value) : ''
        if (isRecovery.value) return text !== '' || 'Digite o código de recuperação.'
        return APP_CODE_PATTERN.test(text) || 'Digite os 6 números do aplicativo.'
      },
    },
  })
  const [code] = defineField('code')

  const verify = useAction(
    async (value: string) => {
      try {
        await completeMfa(challenge(), isRecovery.value ? { recoveryCode: value } : { code: value })
      } catch (error) {
        if (getErrorCode(error) !== 'gone') throw error
        toast.error('A verificação expirou. Entre novamente com a sua senha.')
        handlers.onExpired()
        return
      }
      handlers.onVerified()
    },
    { toastError: false },
  )

  const submit = handleSubmit((values) => verify.run(compact(values.code)))

  function toggleRecovery(): void {
    isRecovery.value = !isRecovery.value
    verify.clearError()
    resetForm()
  }

  return {
    code,
    errors,
    submit,
    isRecovery,
    toggleRecovery,
    isPending: verify.isPending,
    errorMessage: verify.errorMessage,
  }
}
