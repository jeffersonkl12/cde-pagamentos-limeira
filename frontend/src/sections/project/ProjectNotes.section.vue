<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import NoteCard from '@components/project/NoteCard.component.vue'
import NoteCreateDialog from '@components/project/NoteCreateDialog.component.vue'
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@components/ui/tabs'
import { useCurrentUser } from '@composables/current-user.composable'
import { NOTE_VIEW, useNotes } from '@composables/notes.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useCurrentProject } from '@composables/project.composable'
import { PHASE } from '@constants/phase.constants'
import { PlusIcon } from '@lucide/vue'
import type { NoteInput } from '@typings/note.types'
import { getCurrentPhase } from '@utils/project.utils'
import { computed, ref, toRef } from 'vue'

const props = defineProps<{ projectId: string }>()
const { project } = useCurrentProject()
const { isTeam } = useCurrentUser()
const { forProject } = usePermissions()

const mySide = computed(() => (isTeam.value ? 'limeira' : 'client'))
const {
  visible,
  waitingOnMe,
  view,
  isFirstLoad,
  errorMessage,
  reload,
  create,
  reply,
  address,
  close,
} = useNotes(toRef(props, 'projectId'), mySide)

const isCreating = ref(false)
const canWrite = computed(() => (project.value ? forProject(project.value).canWriteNotes : false))
const defaultPhase = computed(() =>
  project.value ? (getCurrentPhase(project.value.phases) ?? PHASE.conceptual) : PHASE.conceptual,
)
const isBusy = computed(
  () => reply.isPending.value || address.isPending.value || close.isPending.value,
)

function setView(value: string | number): void {
  const next = Object.values(NOTE_VIEW).find((item) => item === value)
  if (next) view.value = next
}

async function submit(input: NoteInput): Promise<void> {
  if (await create.run(input)) isCreating.value = false
}
</script>

<template>
  <section class="flex flex-col gap-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <Tabs :model-value="view" @update:model-value="setView">
        <TabsList>
          <TabsTrigger :value="NOTE_VIEW.all">Abertas</TabsTrigger>
          <TabsTrigger :value="NOTE_VIEW.mine"
            >Esperando você ({{ waitingOnMe.length }})</TabsTrigger
          >
          <TabsTrigger :value="NOTE_VIEW.closed">Encerradas</TabsTrigger>
        </TabsList>
      </Tabs>
      <Button v-if="canWrite" @click="isCreating = true">
        <PlusIcon />
        Nova nota
      </Button>
    </div>
    <Alert v-if="!canWrite && project && !project.cancelled">
      <AlertDescription>
        Só
        {{
          isTeam
            ? 'a coordenação do projeto'
            : (project.coordClient?.name ?? 'o coordenador do seu projeto')
        }}
        escreve e responde notas. Você pode acompanhar tudo por aqui.
      </AlertDescription>
    </Alert>
    <AsyncBlock
      :is-loading="isFirstLoad"
      :error="errorMessage"
      :is-empty="visible.length === 0"
      empty-title="Nenhuma nota aqui"
      empty-text="Notas são o jeito de tirar dúvidas e pedir correções direto no projeto."
      @retry="reload"
    >
      <div class="flex flex-col gap-3">
        <NoteCard
          v-for="note in visible"
          :key="note.id"
          :note="note"
          :pending="isBusy"
          @reply="reply.run"
          @address="address.run"
          @close="close.run"
        />
      </div>
    </AsyncBlock>
    <NoteCreateDialog
      v-model:open="isCreating"
      :pending="create.isPending.value"
      :error="create.errorMessage.value"
      :default-phase="defaultPhase"
      @submit="submit"
    />
  </section>
</template>
