<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ReasonDialog from '@components/common/ReasonDialog.component.vue'
import ApprovalChecklist from '@components/project/ApprovalChecklist.component.vue'
import ApprovalPanel from '@components/project/ApprovalPanel.component.vue'
import FileList from '@components/project/FileList.component.vue'
import ModelViewer from '@components/project/ModelViewer.component.vue'
import RevisionPanel from '@components/project/RevisionPanel.component.vue'
import SheetSetList from '@components/project/SheetSetList.component.vue'
import SheetViewer from '@components/project/SheetViewer.component.vue'
import TeamPhasePanel from '@components/project/TeamPhasePanel.component.vue'
import { Alert, AlertDescription, AlertTitle } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { useCurrentUser } from '@composables/current-user.composable'
import { useDownload } from '@composables/download.composable'
import { useNoteCreation } from '@composables/notes.composable'
import { usePermissions } from '@composables/permissions.composable'
import { usePhase } from '@composables/phase.composable'
import { useCurrentProject } from '@composables/project.composable'
import { PHASE_INFO, PHASE_KIND, type Phase } from '@constants/phase.constants'
import { LockIcon } from '@lucide/vue'
import type { ChecklistItem, RevisionItem, SheetSet } from '@typings/phase.types'
import { describeRevision } from '@utils/revision.utils'
import { computed, ref, toRef } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

const props = defineProps<{ projectId: string; phase: Phase }>()
const router = useRouter()
const { project } = useCurrentProject()
const { isTeam } = useCurrentUser()
const { forProject } = usePermissions()
const { download } = useDownload()

const projectId = toRef(props, 'projectId')
const phase = toRef(props, 'phase')
const {
  detail,
  currentRevision,
  olderRevisions,
  isFirstLoad,
  errorMessage,
  reload,
  approve,
  requestAdjustments,
  markViewed,
  share,
  publish,
} = usePhase(projectId, phase)
const createNote = useNoteCreation(projectId)

const info = computed(() => PHASE_INFO[props.phase])
const access = computed(() => (project.value ? forProject(project.value) : null))
const isApprovable = computed(() => detail.value !== null && detail.value.checklist.length > 0)

const viewingItem = ref<RevisionItem | null>(null)
const isModelOpen = ref(false)
const viewingSet = ref<SheetSet | null>(null)
const isSheetOpen = ref(false)
const isApproving = ref(false)
const isAdjusting = ref(false)

function openItem(item: RevisionItem): void {
  viewingItem.value = item
  isModelOpen.value = true
  markViewed(item.code)
}

function openSet(set: SheetSet): void {
  viewingSet.value = set
  isSheetOpen.value = true
  markViewed(set.discipline)
}

async function confirmApproval(notes: string): Promise<void> {
  if (await approve.run(notes)) isApproving.value = false
}

async function confirmAdjustments(notes: string): Promise<void> {
  if (await requestAdjustments.run(notes)) isAdjusting.value = false
}

async function commentOnSheet(payload: { sheetCode: string; text: string }): Promise<void> {
  const done = await createNote.run({
    kind: 'comment',
    phase: props.phase,
    title: `Comentário na prancha ${payload.sheetCode}`,
    body: payload.text,
    sheetCode: payload.sheetCode,
  })
  if (done) isSheetOpen.value = false
}

function goToChecklistTarget(target: ChecklistItem['target']): void {
  if (target === 'notes') router.push(`/projetos/${props.projectId}/notas`)
  else document.getElementById('phase-content')?.scrollIntoView({ behavior: 'smooth' })
}
</script>

<template>
  <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" :skeletons="3" @retry="reload">
    <div v-if="detail" class="grid items-start gap-6 lg:grid-cols-[1fr_21rem]">
      <div id="phase-content" class="flex min-w-0 flex-col gap-4">
        <TeamPhasePanel
          v-if="isTeam"
          :kind="info.kind"
          :status="detail.status"
          :can-act="access?.isLimeiraCoordinator ?? false"
          :pending="share.isPending.value || publish.isPending.value"
          @share="share.run([])"
          @publish="publish.run()"
        />
        <Alert v-if="detail.lockedReason">
          <LockIcon />
          <AlertTitle>Esta etapa ainda não começou</AlertTitle>
          <AlertDescription>{{ detail.lockedReason }}</AlertDescription>
        </Alert>

        <Card>
          <CardContent class="grid gap-4 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <TypographyText as="span" size="caption" tone="muted" class="font-semibold uppercase"
                >O que entregamos</TypographyText
              >
              <TypographyText size="sm">{{ info.whatWeDeliver }}</TypographyText>
            </div>
            <div class="flex flex-col gap-1">
              <TypographyText
                as="span"
                size="caption"
                tone="primary"
                class="font-semibold uppercase"
                >Sua parte</TypographyText
              >
              <TypographyText size="sm">{{ info.yourPart }}</TypographyText>
            </div>
          </CardContent>
        </Card>

        <template v-if="!detail.lockedReason">
          <Card v-if="info.kind === PHASE_KIND.documents">
            <CardContent class="flex flex-col items-start gap-3">
              <TypographyText
                >Os documentos desta etapa ficam na aba Documentos do projeto.</TypographyText
              >
              <Button as-child variant="outline"
                ><RouterLink :to="`/projetos/${projectId}/documentos`"
                  >Abrir documentos</RouterLink
                ></Button
              >
            </CardContent>
          </Card>

          <template v-if="info.kind === PHASE_KIND.model">
            <RevisionPanel
              v-if="currentRevision"
              :revision="currentRevision"
              :show-technical="isTeam"
              @open="openItem"
            />
            <FileList
              v-if="currentRevision"
              title="Arquivos desta versão"
              description="O modelo completo e os arquivos de apoio."
              :files="currentRevision.files"
              @download="download"
            />
            <TypographyText v-if="!currentRevision" tone="muted"
              >Ainda não há uma versão compartilhada desta etapa.</TypographyText
            >
            <div v-if="olderRevisions.length > 0" class="flex flex-col gap-2">
              <TypographyText size="sm" tone="muted" class="font-semibold"
                >Versões anteriores</TypographyText
              >
              <ul class="flex flex-col divide-y rounded-lg border bg-card">
                <li
                  v-for="revision in olderRevisions"
                  :key="revision.code"
                  class="flex items-center justify-between gap-3 p-3"
                >
                  <TypographyText size="sm" class="font-semibold">{{
                    describeRevision(revision).title
                  }}</TypographyText>
                  <TypographyText size="caption" tone="muted">{{
                    describeRevision(revision).detail
                  }}</TypographyText>
                </li>
              </ul>
            </div>
          </template>

          <SheetSetList
            v-if="info.kind === PHASE_KIND.sheets"
            :sets="detail.sets"
            @open="openSet"
          />

          <FileList
            v-if="info.kind === PHASE_KIND.delivery"
            title="Arquivos finais do projeto"
            description="Guarde uma cópia: este é o conjunto completo e aprovado."
            :files="detail.finalFiles"
            @download="download"
          />
        </template>
      </div>

      <aside v-if="!isTeam && isApprovable" class="flex flex-col gap-4 lg:sticky lg:top-20">
        <ApprovalChecklist
          v-if="detail.status === 'in_approval'"
          :items="detail.checklist"
          @go="goToChecklistTarget"
        />
        <ApprovalPanel
          :status="detail.status"
          :can-approve="detail.canApprove"
          :cannot-approve-reason="detail.cannotApproveReason"
          :is-decider="access?.canDecide ?? false"
          :decider-name="project?.coordClient?.name ?? 'o coordenador do projeto'"
          :approved-at="detail.approvedAt"
          :approved-by="detail.approvedBy"
          :adjustments-notes="detail.adjustments?.notes ?? null"
          @approve="isApproving = true"
          @adjust="isAdjusting = true"
        />
      </aside>
    </div>

    <ModelViewer
      v-model:open="isModelOpen"
      :item="viewingItem"
      :version-label="currentRevision ? describeRevision(currentRevision).title : ''"
    />
    <SheetViewer
      v-model:open="isSheetOpen"
      :set="viewingSet"
      :can-comment="access?.canWriteNotes ?? false"
      :pending="createNote.isPending.value"
      @comment="commentOnSheet"
    />
    <ReasonDialog
      v-model:open="isApproving"
      :title="`Aprovar ${info.title.toLowerCase()}?`"
      description="A aprovação é definitiva: a Limeira passa para a próxima etapa e esta versão fica registrada como aprovada."
      label="Quer deixar alguma observação? (opcional)"
      confirm-label="Sim, aprovar"
      :required="false"
      :pending="approve.isPending.value"
      :error="approve.errorMessage.value"
      @confirm="confirmApproval"
    />
    <ReasonDialog
      v-model:open="isAdjusting"
      title="Pedir ajustes"
      description="A Limeira prepara uma nova versão e avisa você assim que estiver pronta."
      label="O que precisa mudar?"
      hint="Seja específico: ambiente, medida ou prancha. Isso acelera o ajuste."
      confirm-label="Enviar pedido de ajustes"
      :pending="requestAdjustments.isPending.value"
      :error="requestAdjustments.errorMessage.value"
      @confirm="confirmAdjustments"
    />
  </AsyncBlock>
</template>
