import { useAction } from '@composables/action.composable'
import { regenerateRecoveryCodes } from '@services/auth.service'
import { checkAppCode, compactCode } from '@utils/code.utils'
import { useForm } from 'vee-validate'
import { ref } from 'vue'

/** New recovery codes, for whoever lost or used up the old ones. */
export function useRecoveryCodesForm() {
  /** Answered once by the api; dropped when the dialog is closed. */
  const recoveryCodes = ref<string[]>([])

  const { defineField, handleSubmit, errors, resetForm } = useForm<{ code: string }>({
    initialValues: { code: '' },
    validationSchema: { code: checkAppCode },
  })
  const [code] = defineField('code')

  const regenerate = useAction(
    async (value: string) => {
      recoveryCodes.value = await regenerateRecoveryCodes(value)
    },
    { toastError: false },
  )

  const submit = handleSubmit((values) => regenerate.run(compactCode(values.code)))

  function reset(): void {
    recoveryCodes.value = []
    regenerate.clearError()
    resetForm()
  }

  return {
    code,
    errors,
    submit,
    reset,
    recoveryCodes,
    isPending: regenerate.isPending,
    errorMessage: regenerate.errorMessage,
  }
}
