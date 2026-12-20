<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ReasonDialog from '@components/common/ReasonDialog.component.vue'
import DocumentRow from '@components/project/DocumentRow.component.vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { useDocuments } from '@composables/documents.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useCurrentProject } from '@composables/project.composable'
import type { ProjectDocument } from '@typings/document.types'
import { computed, ref, toRef } from 'vue'
import { toast } from 'vue-sonner'

const props = defineProps<{ projectId: string }>()
const { project } = useCurrentProject()
const { forProject } = usePermissions()
const {
  preliminary,
  complementary,
  documents,
  isFirstLoad,
  errorMessage,
  reload,
  pickFile,
  isUploading,
  confer,
} = useDocuments(toRef(props, 'projectId'))

const access = computed(() => (project.value ? forProject(project.value) : null))
const returning = ref<string | null>(null)
const isReturnOpen = computed({
  get: () => returning.value !== null,
  set: (open) => {
    if (!open) returning.value = null
  },
})

function canUpload(document: ProjectDocument): boolean {
  if (!access.value) return false
  return document.side === 'client'
    ? access.value.isClientCoordinator
    : access.value.isLimeiraCoordinator
}

function download(document: ProjectDocument): void {
  toast.info(
    `Download de “${document.files.at(-1)?.name ?? document.name}” (simulado nesta demonstração).`,
  )
}

async function sendReturn(reason: string): Promise<void> {
  if (!returning.value) return
  if (await confer.run(returning.value, 'returned', reason)) returning.value = null
}
</script>

<template>
  <AsyncBlock
    :is-loading="isFirstLoad"
    :error="errorMessage"
    :is-empty="documents.length === 0"
    empty-title="Nenhum documento ainda"
    empty-text="Os documentos do projeto aparecem aqui conforme forem enviados."
    @retry="reload"
  >
    <div class="flex flex-col gap-4">
      <Card
        v-for="group in [
          {
            key: 'prelim',
            title: 'Documentos do estudo preliminar',
            hint: 'Os que você envia e os que a Limeira prepara.',
            items: preliminary,
          },
          {
            key: 'compl',
            title: 'Documentos complementares',
            hint: 'Memoriais, listas e responsabilidades técnicas.',
            items: complementary,
          },
        ].filter((item) => item.items.length > 0)"
        :key="group.key"
      >
        <CardHeader>
          <CardTitle>{{ group.title }}</CardTitle>
          <CardDescription>{{ group.hint }}</CardDescription>
        </CardHeader>
        <CardContent class="p-0">
          <ul class="flex flex-col divide-y border-t">
            <DocumentRow
              v-for="document in group.items"
              :key="document.id"
              :document="document"
              :can-upload="canUpload(document)"
              :can-confer="document.side === 'client' && (access?.isLimeiraCoordinator ?? false)"
              :busy="isUploading || confer.isPending.value"
              @upload="pickFile"
              @approve="(id) => confer.run(id, 'approved', '')"
              @return="(id) => (returning = id)"
              @download="download"
            />
          </ul>
        </CardContent>
      </Card>
    </div>
    <ReasonDialog
      v-model:open="isReturnOpen"
      title="Devolver documento"
      description="O cliente vai receber o motivo e poderá enviar o arquivo de novo."
      label="O que falta ou está errado?"
      confirm-label="Devolver ao cliente"
      :pending="confer.isPending.value"
      :error="confer.errorMessage.value"
      @confirm="sendReturn"
    />
  </AsyncBlock>
</template>
