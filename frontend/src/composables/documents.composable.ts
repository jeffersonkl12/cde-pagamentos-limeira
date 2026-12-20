import { useAction } from '@composables/action.composable'
import { useCurrentProject } from '@composables/project.composable'
import { useResource } from '@composables/resource.composable'
import { DOCUMENT_GROUP } from '@constants/status.constants'
import { conferDocument, fetchDocuments, uploadDocumentFile } from '@services/document.service'
import { useProjectStore } from '@stores/project.store'
import type { ProjectDocument } from '@typings/document.types'
import { useFileDialog } from '@vueuse/core'
import { computed, type Ref, ref } from 'vue'

const noDocuments: ProjectDocument[] = []

export function useDocuments(projectId: Ref<string>) {
  const store = useProjectStore()
  const { refreshProject } = useCurrentProject()
  const {
    data: documents,
    isFirstLoad,
    errorMessage,
    reload,
  } = useResource(() => fetchDocuments(projectId.value), noDocuments, [
    projectId,
    () => store.revision,
  ])

  const preliminary = computed(() =>
    documents.value.filter((item) => item.group === DOCUMENT_GROUP.preliminary),
  )
  const complementary = computed(() =>
    documents.value.filter((item) => item.group === DOCUMENT_GROUP.complementary),
  )

  // The file picker is real; the upload only records the file name (mock phase).
  const pickingFor = ref<string | null>(null)
  const { open: openPicker, onChange } = useFileDialog({ multiple: false })

  const upload = useAction(
    (documentId: string, fileName: string) =>
      uploadDocumentFile(projectId.value, documentId, fileName),
    { success: 'Arquivo enviado. A Limeira vai conferir.', onSuccess: refreshProject },
  )

  onChange((files) => {
    const file = files?.[0]
    if (file && pickingFor.value) upload.run(pickingFor.value, file.name)
  })

  function pickFile(documentId: string): void {
    pickingFor.value = documentId
    openPicker()
  }

  const confer = useAction(
    (documentId: string, decision: 'approved' | 'returned', reason: string) =>
      conferDocument(projectId.value, documentId, decision, reason),
    { success: 'Conferência registrada.', onSuccess: refreshProject },
  )

  return {
    documents,
    preliminary,
    complementary,
    isFirstLoad,
    errorMessage,
    reload,
    pickFile,
    isUploading: upload.isPending,
    confer,
  }
}
