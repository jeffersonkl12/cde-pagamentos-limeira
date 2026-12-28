<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import ReasonDialog from '@components/common/ReasonDialog.component.vue'
import ContactFooter from '@components/project/ContactFooter.component.vue'
import IfcUploadDialog from '@components/project/IfcUploadDialog.component.vue'
import NewDocumentDialog from '@components/project/NewDocumentDialog.component.vue'
import NoteCreateDialog from '@components/project/NoteCreateDialog.component.vue'
import PendingList from '@components/project/PendingList.component.vue'
import ProjectHero from '@components/project/ProjectHero.component.vue'
import ProjectRecord from '@components/project/ProjectRecord.component.vue'
import ReleaseSheetsDialog from '@components/project/ReleaseSheetsDialog.component.vue'
import ReplanningCard from '@components/project/ReplanningCard.component.vue'
import ScheduleOverview from '@components/project/ScheduleOverview.component.vue'
import SendFilesDialog from '@components/project/SendFilesDialog.component.vue'
import SheetUploadDialog from '@components/project/SheetUploadDialog.component.vue'
import StageMenu from '@components/project/StageMenu.component.vue'
import ReaderDialog from '@components/reader/ReaderDialog.component.vue'
import ReaderFrame from '@components/reader/ReaderFrame.component.vue'
import { Alert, AlertDescription, AlertTitle } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Tabs, TabsContent } from '@components/ui/tabs'
import { TypographyText } from '@components/ui/typography'
import { useModelThumbnail } from '@composables/model-thumbnail.composable'
import { useProjectActions } from '@composables/project-actions.composable'
import { useProjectView } from '@composables/project-view.composable'
import { useReader } from '@composables/reader.composable'
import { PHONE_QUERY } from '@constants/reader.constants'
import { DownloadIcon } from '@lucide/vue'
import ProjectStage from '@sections/project/ProjectStage.section.vue'
import type { StageKey } from '@typings/project-view.types'
import { useMediaQuery } from '@vueuse/core'
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{ projectId: string; phase?: string; tab: 'project' | 'schedule' }>()
const router = useRouter()

const {
  view,
  bundle,
  viewer,
  userName,
  isTeam,
  isLoading,
  errorMessage,
  reload,
  revision,
  logFilter,
  logLines,
  recentLogLines,
  logFileUrl,
} = useProjectView(
  () => props.projectId,
  () => props.phase,
)
const {
  dialog,
  textDialog,
  confirmDialog,
  open,
  close,
  confirm,
  isPending,
  errorMessage: actionError,
  acknowledge,
  isAcknowledging,
} = useProjectActions(() => props.projectId, reload)

const isMenuCollapsed = ref(false)
const isPhone = useMediaQuery(PHONE_QUERY)

const reader = useReader({
  bundle: () => bundle.value,
  viewer: () => viewer.value,
  userName: () => userName.value,
  reload,
})
const thumbnail = useModelThumbnail({
  bundle: () => bundle.value,
  viewer: () => viewer.value,
  model: () => view.value?.stage.model?.viewer ?? null,
  isPaused: () => reader.dialog.value !== null,
  reload,
})
// Refs inside an object are not unwrapped by the template.
const readerDialog = reader.dialog
const isDrawing = thumbnail.isDrawing

function openModel(options: { ownWindow?: boolean; showNotes?: boolean; noteCode?: string }): void {
  const model = view.value?.stage.model?.viewer
  if (!model) return
  const request = { phase: model.phase, revision: model.revision, ...options }
  if (options.ownWindow) reader.openWindow(request)
  else reader.open(request)
}

function openStage(stage: StageKey): void {
  router.push({ name: 'project-phase', params: { projectId: props.projectId, phase: stage } })
}

function openTarget(target: StageKey | 'schedule'): void {
  if (target === 'schedule') {
    router.push({ name: 'project-schedule', params: { projectId: props.projectId } })
    return
  }
  openStage(target)
}

function selectTab(tab: string | number): void {
  const name = tab === 'schedule' ? 'project-schedule' : 'project'
  router.push({ name, params: { projectId: props.projectId } })
}

function openProject(projectId: string): void {
  router.push({ name: 'project', params: { projectId } })
}
</script>

<template>
  <AsyncBlock :is-loading="isLoading" :error="errorMessage" @retry="reload">
    <template v-if="view">
      <Alert
        v-for="banner in view.banners"
        :key="banner.key"
        :variant="banner.isAlert ? 'destructive' : 'default'"
      >
        <AlertTitle>{{ banner.title }}</AlertTitle>
        <AlertDescription>{{ banner.text }}</AlertDescription>
      </Alert>

      <section
        v-if="view.delivery"
        class="flex flex-wrap items-center justify-between gap-3 rounded-sm bg-card p-4"
      >
        <TypographyText size="sm" class="flex-1 basis-60">{{ view.delivery.text }}</TypographyText>
        <Button as-child>
          <a :href="view.delivery.href" download><DownloadIcon />Baixar a pasta do projeto</a>
        </Button>
      </section>

      <PendingList
        v-for="box in view.pendingBoxes"
        :key="box.title"
        :box="box"
        @open="openTarget"
      />

      <Tabs :model-value="tab" class="gap-4" @update:model-value="selectTab">
        <ProjectHero :hero="view.hero" @select="openProject" />

        <TabsContent value="project">
          <div
            class="grid gap-4"
            :class="
              isMenuCollapsed
                ? 'md:grid-cols-[4.5rem_minmax(0,1fr)]'
                : 'md:grid-cols-[14.5rem_minmax(0,1fr)]'
            "
          >
            <StageMenu
              v-model:collapsed="isMenuCollapsed"
              :items="view.stages"
              :selected="view.stage.key"
              @select="openStage"
            />
            <ProjectStage
              :stage="view.stage"
              :project-id="projectId"
              :is-phone="isPhone"
              :is-drawing="isDrawing"
              @ask="open"
              @model="openModel"
              @revision="revision = $event"
            />
          </div>
        </TabsContent>

        <TabsContent value="schedule" class="flex flex-col gap-4">
          <ReplanningCard
            v-if="view.replanning"
            :replanning="view.replanning"
            :pending="isAcknowledging"
            @acknowledge="acknowledge"
          />
          <div class="rounded-sm bg-card p-4 sm:p-6">
            <ScheduleOverview :schedule="view.schedule" />
          </div>
        </TabsContent>
      </Tabs>

      <ProjectRecord
        v-model:filter="logFilter"
        :lines="recentLogLines"
        :total="view.log.length"
        :filtered="logLines.length"
        :latest="view.log[0] ?? null"
        :is-team="isTeam"
        :file-url="logFileUrl"
        :file-name="`registro-${projectId}.txt`"
      />

      <Button
        v-if="view.canCancel"
        variant="destructive"
        class="self-start"
        @click="open({ kind: 'cancel', title: 'Cancelar o projeto' })"
        >Cancelar o projeto</Button
      >

      <ContactFooter :contact="view.contact" />

      <ReasonDialog
        :open="textDialog !== null"
        :title="dialog?.title ?? ''"
        :description="textDialog?.description"
        :label="textDialog?.label ?? ''"
        :confirm-label="textDialog?.confirm ?? ''"
        :required="textDialog?.required ?? true"
        :destructive="textDialog?.destructive ?? false"
        :pending="isPending"
        :error="actionError"
        @update:open="close"
        @confirm="confirm({ text: $event })"
      />
      <ConfirmDialog
        :open="confirmDialog !== null"
        :title="dialog?.title ?? ''"
        :description="confirmDialog?.description"
        :confirm-label="confirmDialog?.confirm ?? ''"
        :pending="isPending"
        :error="actionError"
        @update:open="close"
        @confirm="confirm()"
      />
      <ReaderDialog
        :open="readerDialog !== null"
        :title="readerDialog?.title ?? ''"
        :subtitle="readerDialog?.subtitle ?? ''"
        @close="reader.close"
        @detach="reader.detach"
        @frame="reader.attachFrame"
      />
      <!-- Out of sight but drawn: the reader needs a sized frame to take the picture. -->
      <ReaderFrame
        v-if="isDrawing"
        title="Leitor IFC (imagens)"
        class="pointer-events-none fixed top-0 -left-[200rem] h-[50rem] w-[80rem] opacity-0"
        aria-hidden="true"
        tabindex="-1"
        @frame="thumbnail.attachFrame"
      />
      <NoteCreateDialog
        :open="dialog?.kind === 'note'"
        :heading="dialog?.title ?? ''"
        :pending="isPending"
        :error="actionError"
        @update:open="close"
        @submit="confirm({ note: $event })"
      />
      <SendFilesDialog
        :open="dialog?.kind === 'send'"
        :title="dialog?.title ?? ''"
        :description="dialog?.kind === 'send' ? dialog.description : ''"
        :needs-name="dialog?.kind === 'send' && dialog.code === null"
        :pending="isPending"
        :error="actionError"
        @update:open="close"
        @confirm="(name, files) => confirm({ text: name, files })"
      />
      <IfcUploadDialog
        :open="dialog?.kind === 'ifc'"
        :title="dialog?.title ?? ''"
        :description="dialog?.kind === 'ifc' ? dialog.publishing.hint : ''"
        :disciplines="dialog?.kind === 'ifc' ? dialog.publishing.disciplines : []"
        :only="dialog?.kind === 'ifc' ? dialog.discipline : null"
        :pending="isPending"
        :error="actionError"
        @update:open="close"
        @confirm="confirm({ ifc: $event })"
      />
      <SheetUploadDialog
        :open="dialog?.kind === 'sheets'"
        :title="dialog?.title ?? ''"
        :upload="dialog?.kind === 'sheets' ? dialog.upload : null"
        :pending="isPending"
        :error="actionError"
        @update:open="close"
        @confirm="confirm({ files: $event })"
      />
      <ReleaseSheetsDialog
        :open="dialog?.kind === 'release'"
        :title="dialog?.title ?? ''"
        :upload="dialog?.kind === 'release' ? dialog.upload : null"
        :pending="isPending"
        :error="actionError"
        @update:open="close"
        @confirm="confirm({ files: $event })"
      />
      <NewDocumentDialog
        :open="dialog?.kind === 'newDocument'"
        :title="dialog?.title ?? ''"
        :spec="dialog?.kind === 'newDocument' ? dialog.spec : null"
        :pending="isPending"
        :error="actionError"
        @update:open="close"
        @confirm="confirm({ document: $event })"
      />
    </template>
  </AsyncBlock>
</template>
