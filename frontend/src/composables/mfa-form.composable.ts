import { useAction } from '@composables/action.composable'
import { useAuth } from '@composables/auth.composable'
import { APP_CODE_PATTERN } from '@constants/auth.constants'
import { getErrorCode } from '@services/error.service'
import { compactCode } from '@utils/code.utils'
import { useForm } from 'vee-validate'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

interface MfaHandlers {
  onVerified: () => void
  /** The challenge ran out: only a new sign-in gives another one. */
  onExpired: () => void
}

/** The second step of a sign-in: a code of the authenticator app, or a recovery code. */
export function useMfaForm(challenge: () => string, handlers: MfaHandlers) {
  const { completeMfa } = useAuth()
  const isRecovery = ref(false)

  const { defineField, handleSubmit, errors, resetForm } = useForm<{ code: string }>({
    initialValues: { code: '' },
    validationSchema: {
      code: (value: unknown) => {
        const text = typeof value === 'string' ? compactCode(value) : ''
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

  const submit = handleSubmit((values) => verify.run(compactCode(values.code)))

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
