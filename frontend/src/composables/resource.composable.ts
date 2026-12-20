import { getErrorMessage } from '@services/error.service'
import { useAsyncState } from '@vueuse/core'
import { computed, type WatchSource, watch } from 'vue'

/**
 * Loads data once and again whenever a watched source changes.
 * `isFirstLoad` is true only before the first answer, so a reload keeps the old data on screen.
 */
export function useResource<T>(
  fetcher: () => Promise<T>,
  initial: T,
  reloadOn: WatchSource[] = [],
) {
  const { state, isLoading, isReady, error, execute } = useAsyncState(fetcher, initial, {
    shallow: true,
    resetOnExecute: false,
    onError: () => undefined,
  })

  const errorMessage = computed(() => (error.value ? getErrorMessage(error.value) : null))
  const isFirstLoad = computed(() => isLoading.value && !isReady.value)

  async function reload(): Promise<void> {
    await execute(0)
  }

  if (reloadOn.length > 0) watch(reloadOn, reload)

  return { data: state, isLoading, isFirstLoad, errorMessage, reload }
}
