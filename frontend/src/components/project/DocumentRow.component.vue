<script setup lang="ts">
import StatusBadge from '@components/common/StatusBadge.component.vue'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import { TypographyText } from '@components/ui/typography'
import { DOCUMENT_REVIEW_VIEW } from '@constants/status.constants'
import { DownloadIcon, FileTextIcon, UploadIcon } from '@lucide/vue'
import type { ProjectDocument } from '@typings/document.types'
import { describeDeadline, formatDate } from '@utils/date.utils'

defineProps<{
  document: ProjectDocument
  canUpload: boolean
  canConfer: boolean
  busy: boolean
}>()
const emit = defineEmits<{
  upload: [documentId: string]
  approve: [documentId: string]
  return: [documentId: string]
  download: [document: ProjectDocument]
}>()
</script>

<template>
  <li class="flex flex-col gap-3 p-4">
    <div class="flex items-start gap-3">
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
      >
        <FileTextIcon class="size-4" />
      </span>
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <TypographyText class="font-semibold">{{ document.name }}</TypographyText>
        <TypographyText size="caption" tone="muted">
          {{ document.code }}<template v-if="document.rev"> · versão {{ document.rev }}</template>
          <template v-if="document.deliveredOn">
            · enviado em {{ formatDate(document.deliveredOn) }}</template
          >
        </TypographyText>
        <TypographyText v-if="document.pending" size="sm" tone="warning">{{
          document.pending
        }}</TypographyText>
        <TypographyText
          v-if="document.review === 'returned' && document.returnReason"
          size="sm"
          tone="warning"
        >
          Motivo da devolução: {{ document.returnReason }}
        </TypographyText>
        <TypographyText
          v-if="document.review === 'pending' && document.reviewDueOn"
          size="caption"
          tone="muted"
        >
          Conferência {{ describeDeadline(document.reviewDueOn) }}
        </TypographyText>
      </div>
      <div class="flex shrink-0 flex-col items-end gap-1">
        <StatusBadge v-if="document.review" :view="DOCUMENT_REVIEW_VIEW[document.review]" />
        <Badge v-else-if="document.files.length === 0" variant="muted">Ainda não enviado</Badge>
        <Badge v-else variant="success">Disponível</Badge>
      </div>
    </div>
    <div class="flex flex-wrap gap-2 pl-12">
      <Button
        v-if="document.files.length > 0"
        size="sm"
        variant="outline"
        @click="emit('download', document)"
      >
        <DownloadIcon />
        Baixar
      </Button>
      <Button v-if="canUpload" size="sm" :disabled="busy" @click="emit('upload', document.id)">
        <UploadIcon />
        {{ document.files.length > 0 ? 'Enviar nova versão' : 'Enviar arquivo' }}
      </Button>
      <template v-if="canConfer && document.review === 'pending'">
        <Button size="sm" :disabled="busy" @click="emit('approve', document.id)">Aprovar</Button>
        <Button size="sm" variant="outline" :disabled="busy" @click="emit('return', document.id)"
          >Devolver</Button
        >
      </template>
    </div>
  </li>
</template>
