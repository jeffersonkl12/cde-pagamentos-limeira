import { useAction } from '@composables/action.composable'
import { disableMfa } from '@services/auth.service'
import { useSessionStore } from '@stores/session.store'
import { checkAppCode, compactCode } from '@utils/code.utils'
import { useForm } from 'vee-validate'

interface DisableValues {
  password: string
  code: string
}

/** Turning the second factor off, for the roles that are not obliged to have it. */
export function useMfaDisableForm() {
  const session = useSessionStore()

  const { defineField, handleSubmit, errors, resetForm } = useForm<DisableValues>({
    initialValues: { password: '', code: '' },
    validationSchema: {
      password: (value: unknown) => Boolean(value) || 'Digite a sua senha.',
      code: checkAppCode,
    },
  })
  const [password] = defineField('password')
  const [code] = defineField('code')

  const disable = useAction(
    async (values: DisableValues) => {
      await disableMfa(values.password, compactCode(values.code))
      session.updateMfa({ enabled: false })
    },
    { success: 'Verificação em duas etapas desativada.', toastError: false },
  )

  /** Resolves to `true` when the factor was turned off. */
  async function submit(): Promise<boolean> {
    let isDone = false
    await handleSubmit(async (values) => {
      isDone = await disable.run(values)
    })()
    return isDone
  }

  function reset(): void {
    disable.clearError()
    resetForm()
  }

  return {
    password,
    code,
    errors,
    submit,
    reset,
    isPending: disable.isPending,
    errorMessage: disable.errorMessage,
  }
}
