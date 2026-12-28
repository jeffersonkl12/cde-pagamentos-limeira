<script setup lang="ts">
import ApprovalCard from '@components/project/ApprovalCard.component.vue'
import CodeGuideDialog from '@components/project/CodeGuideDialog.component.vue'
import DocumentList from '@components/project/DocumentList.component.vue'
import ModelCard from '@components/project/ModelCard.component.vue'
import NoteList from '@components/project/NoteList.component.vue'
import SheetSetCards from '@components/project/SheetSetCards.component.vue'
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { UploadIcon } from '@lucide/vue'
import type {
  ApprovalBox,
  DocumentLine,
  ModelPublishing,
  NewDocument,
  NoteView,
  ProjectDialog,
  SheetSetView,
  StageContent,
} from '@typings/project-view.types'

const props = defineProps<{
  stage: StageContent
  projectId: string
  isPhone: boolean
  isDrawing: boolean
}>()
const emit = defineEmits<{
  ask: [dialog: ProjectDialog]
  revision: [code: string]
  /** Opens the model of the selected revision, here or in a window of its own. */
  model: [options: { ownWindow?: boolean; showNotes?: boolean; noteCode?: string }]
}>()

const CLIENT_SEND = 'A Limeira confere o que você enviar.'
const TEAM_SEND = 'O cliente é avisado assim que você enviar.'

function decide(kind: 'approve' | 'adjust', box: ApprovalBox): void {
  const title = kind === 'approve' ? box.approveLabel : `Solicitar ajustes — ${props.stage.name}`
  emit('ask', { kind, phase: box.phase, title })
}

function addNote(sheetCode: string | null): void {
  const phase = props.stage.key
  if (phase !== 'conceptual' && phase !== 'basic' && phase !== 'executive') return
  const title = sheetCode ? `Comentário na prancha ${sheetCode}` : `Nova nota — ${props.stage.name}`
  emit('ask', { kind: 'note', phase, sheetCode, title })
}

function onNote(kind: 'reply' | 'address' | 'close', note: NoteView): void {
  const titles = { reply: 'Responder', address: 'Atender na próxima revisão', close: 'Encerrar' }
  emit('ask', { kind, noteId: note.id, title: `${titles[kind]}: ${note.code}` })
}

function onDocument(kind: 'accept' | 'refuse' | 'resend' | 'upload', line: DocumentLine): void {
  if (kind === 'resend' || kind === 'upload') {
    const isFirst = kind === 'upload' && line.isPending
    emit('ask', {
      kind: 'send',
      code: line.code,
      description: kind === 'resend' ? CLIENT_SEND : TEAM_SEND,
      title: `${isFirst ? 'Subir' : 'Nova versão'}: ${line.name}`,
    })
    return
  }
  const verb = kind === 'accept' ? 'Aprovar' : 'Pedir nova versão'
  emit('ask', { kind, code: line.code, title: `${verb}: ${line.name}` })
}

function sendClientFile(): void {
  emit('ask', { kind: 'send', code: null, description: CLIENT_SEND, title: 'Enviar arquivo' })
}

function createDocument(spec: NewDocument): void {
  emit('ask', { kind: 'newDocument', spec, title: 'Novo documento' })
}

function sendModel(publishing: ModelPublishing, discipline: string | null): void {
  const title = `Compartilhar a revisão ${publishing.nextCode} — ${props.stage.name}`
  emit('ask', { kind: 'ifc', publishing, discipline, title })
}

function publish(publishing: ModelPublishing): void {
  if (publishing.mode === 'preliminary') {
    const title = 'Publicar o Estudo preliminar'
    emit('ask', { kind: 'publishPreliminary', description: publishing.hint, title })
    return
  }
  const title = `Publicar a ${publishing.nextCode} — ${props.stage.name}`
  emit('ask', {
    kind: 'publishModel',
    phase: publishing.phase,
    description: publishing.hint,
    title,
  })
}

function onSheets(set: SheetSetView): void {
  const action = set.action
  if (!action) return
  if (action.kind === 'release') {
    const title = `Pranchas para a obra de ${set.name} — ${action.upload.revision}`
    emit('ask', { kind: 'release', upload: action.upload, title })
    return
  }
  const title = `Pranchas de ${set.name} — ${action.upload.revision}`
  emit('ask', { kind: 'sheets', upload: action.upload, title })
}
</script>

<template>
  <article class="flex min-w-0 flex-col gap-5 rounded-sm bg-card p-4 sm:p-6">
    <header class="flex flex-col gap-2">
      <span class="eyebrow text-muted-foreground">{{ stage.eyebrow }}</span>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-3">
          <TypographyTitle as="h2" size="md">{{ stage.name }}</TypographyTitle>
          <span
            v-if="stage.chip"
            class="rounded-full px-3 py-1 caption font-bold uppercase"
            :class="stage.chip.isDone ? 'bg-success/12 text-success' : 'bg-highlight text-primary'"
            >{{
              stage.chip.label
            }}</span
          >
        </div>
        <CodeGuideDialog :project-id="projectId" />
      </div>
      <TypographyText size="sm" tone="muted">{{ stage.description }}</TypographyText>
      <TypographyText
        v-for="remark in stage.remarks"
        :key="remark"
        size="sm"
        class="rounded-sm bg-background p-3 whitespace-pre-line"
        >{{
          remark
        }}</TypographyText
      >
    </header>

    <ApprovalCard
      v-if="stage.approval"
      :box="stage.approval"
      @approve="decide('approve', stage.approval)"
      @adjust="decide('adjust', stage.approval)"
    />
    <ModelCard
      v-if="stage.model"
      :model="stage.model"
      :is-phone="isPhone"
      :is-drawing="isDrawing"
      @open="emit('model', {})"
      @open-window="emit('model', { ownWindow: true })"
      @show-notes="emit('model', { showNotes: true })"
      @select="emit('revision', $event)"
      @upload="stage.model.publishing && sendModel(stage.model.publishing, $event)"
      @publish="stage.model.publishing && publish(stage.model.publishing)"
    />
    <SheetSetCards
      v-if="stage.sheets.length"
      :sets="stage.sheets"
      :can-comment="stage.canWriteNotes"
      @comment="addNote"
      @act="onSheets"
    />
    <Button
      v-if="stage.newDocument"
      variant="outline"
      size="sm"
      class="self-end"
      @click="createDocument(stage.newDocument)"
    >
      <UploadIcon />Subir documento
    </Button>
    <DocumentList
      v-for="block in stage.documents"
      :key="block.title"
      :block="block"
      @send="sendClientFile"
      @resend="onDocument('resend', $event)"
      @upload="onDocument('upload', $event)"
      @accept="onDocument('accept', $event)"
      @refuse="onDocument('refuse', $event)"
    />
    <section v-if="stage.references.length" class="flex flex-col gap-2">
      <TypographyTitle as="h3" size="sm"
        >Referências públicas consultadas ({{ stage.references.length }})</TypographyTitle
      >
      <ul class="flex list-disc flex-col gap-1 pl-5">
        <li v-for="reference in stage.references" :key="reference" class="body-sm">
          {{ reference }}
        </li>
      </ul>
    </section>
    <NoteList
      v-if="stage.notes"
      :notes="stage.notes"
      :title="stage.key === 'executive' ? 'Comentários nas pranchas' : 'Notas desta etapa'"
      :can-create="stage.canWriteNotes && stage.key !== 'executive'"
      :can-show-in-model="!isPhone && !!stage.model?.viewer"
      @show="emit('model', { noteCode: $event.code })"
      @create="addNote(null)"
      @reply="onNote('reply', $event)"
      @address="onNote('address', $event)"
      @close="onNote('close', $event)"
    />
  </article>
</template>
