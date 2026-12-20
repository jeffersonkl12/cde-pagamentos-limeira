import { useAction } from '@composables/action.composable'
import { useCurrentProject } from '@composables/project.composable'
import { cancelProject } from '@services/project.service'
import { type Ref, ref } from 'vue'

/** The Limeira coordinator can cancel a project; the reason is kept in its history. */
export function useProjectCancel(projectId: Ref<string>) {
  const { refreshProject } = useCurrentProject()
  const isOpen = ref(false)
  const cancel = useAction((reason: string) => cancelProject(projectId.value, reason), {
    success: 'Projeto cancelado.',
    onSuccess: async () => {
      isOpen.value = false
      await refreshProject()
    },
    toastError: false,
  })
  return { isOpen, run: cancel.run, isPending: cancel.isPending, errorMessage: cancel.errorMessage }
}
