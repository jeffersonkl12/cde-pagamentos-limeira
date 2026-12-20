import { useAction } from '@composables/action.composable'
import { useCurrentProject } from '@composables/project.composable'
import { useResource } from '@composables/resource.composable'
import type { Phase } from '@constants/phase.constants'
import {
  approvePhase,
  fetchPhase,
  markItemViewed,
  publishApproved,
  requestPhaseAdjustments,
  uploadRevision,
} from '@services/phase.service'
import { useProjectStore } from '@stores/project.store'
import type { PhaseDetail } from '@typings/phase.types'
import { computed, type Ref } from 'vue'

/** One phase of a project: what was delivered, what is missing to approve and the decisions. */
export function usePhase(projectId: Ref<string>, phase: Ref<Phase>) {
  const store = useProjectStore()
  const { refreshProject } = useCurrentProject()
  const { data, isFirstLoad, errorMessage, reload } = useResource<PhaseDetail | null>(
    () => fetchPhase(projectId.value, phase.value),
    null,
    [projectId, phase, () => store.revision],
  )

  const currentRevision = computed(
    () => data.value?.revisions.find((item) => !item.archived) ?? null,
  )
  const olderRevisions = computed(() => data.value?.revisions.filter((item) => item.archived) ?? [])

  const approve = useAction((notes: string) => approvePhase(projectId.value, phase.value, notes), {
    success: 'Etapa aprovada. Obrigado!',
    onSuccess: refreshProject,
    toastError: false,
  })
  const requestAdjustments = useAction(
    (notes: string) => requestPhaseAdjustments(projectId.value, phase.value, notes),
    {
      success: 'Pedido de ajustes enviado à Limeira.',
      onSuccess: refreshProject,
      toastError: false,
    },
  )
  const markViewed = useAction(
    async (code: string) => {
      await markItemViewed(projectId.value, phase.value, code)
      await reload()
    },
    { toastError: false },
  )

  const share = useAction(
    (fileNames: string[]) => uploadRevision(projectId.value, phase.value, fileNames),
    {
      success: 'Nova versão compartilhada com o cliente.',
      onSuccess: refreshProject,
    },
  )
  const publish = useAction(() => publishApproved(projectId.value, phase.value), {
    success: 'Versão aprovada publicada.',
    onSuccess: refreshProject,
  })

  return {
    detail: data,
    currentRevision,
    olderRevisions,
    isFirstLoad,
    errorMessage,
    reload,
    approve,
    requestAdjustments,
    markViewed: markViewed.run,
    share,
    publish,
  }
}
