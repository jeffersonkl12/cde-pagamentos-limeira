import { getErrorMessage } from '@services/error.service'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

interface ActionOptions<Result> {
  /** Toast shown when the action works. */
  success?: string
  onSuccess?: (result: Result) => void | Promise<void>
  /** Show the error as a toast. Turn it off when the form shows `errorMessage` itself. */
  toastError?: boolean
}

/** Runs a mutation, tracks its pending state and reports the outcome to the person. */
export function useAction<Args extends unknown[], Result>(
  action: (...args: Args) => Promise<Result>,
  options: ActionOptions<Result> = {},
) {
  const isPending = ref(false)
  const errorMessage = ref<string | null>(null)

  /** Resolves to `true` when the action worked. */
  async function run(...args: Args): Promise<boolean> {
    isPending.value = true
    errorMessage.value = null
    try {
      const result = await action(...args)
      if (options.success) toast.success(options.success)
      await options.onSuccess?.(result)
      return true
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
      if (options.toastError !== false) toast.error(errorMessage.value)
      return false
    } finally {
      isPending.value = false
    }
  }

  function clearError(): void {
    errorMessage.value = null
  }

  return { run, isPending, errorMessage, clearError }
}
