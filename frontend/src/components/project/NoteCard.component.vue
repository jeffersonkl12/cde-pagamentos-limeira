<script setup lang="ts">
import StatusBadge from '@components/common/StatusBadge.component.vue'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { Textarea } from '@components/ui/textarea'
import { TypographyText } from '@components/ui/typography'
import { PHASE_INFO } from '@constants/phase.constants'
import { NOTE_KIND_LABEL, NOTE_STATUS_VIEW } from '@constants/status.constants'
import type { Note } from '@typings/note.types'
import { describeDeadline, formatDate } from '@utils/date.utils'
import { computed, ref } from 'vue'

const props = defineProps<{ note: Note; pending: boolean }>()
const emit = defineEmits<{
  reply: [noteId: string, text: string]
  address: [noteId: string, text: string]
  close: [noteId: string]
}>()

const replyText = ref('')
const isReplying = ref(false)

const placeOfNote = computed(() => {
  const parts = [PHASE_INFO[props.note.phase].title]
  if (props.note.sheetTitle) parts.push(props.note.sheetTitle)
  return parts.join(' · ')
})

function send(): void {
  const text = replyText.value.trim()
  if (!text) return
  if (props.note.actions.address) emit('address', props.note.id, text)
  else emit('reply', props.note.id, text)
  replyText.value = ''
  isReplying.value = false
}
</script>

<template>
  <Card>
    <CardContent class="flex flex-col gap-3">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex min-w-0 flex-col gap-1">
          <div class="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{{ NOTE_KIND_LABEL[note.kind] }}</Badge>
            <TypographyText as="span" size="caption" tone="muted"
              >{{ note.code }} · {{ placeOfNote }}</TypographyText
            >
          </div>
          <TypographyText class="font-semibold">{{ note.title }}</TypographyText>
        </div>
        <StatusBadge :view="NOTE_STATUS_VIEW[note.status]" />
      </div>

      <TypographyText size="sm">{{ note.body }}</TypographyText>
      <TypographyText size="caption" tone="muted">
        {{ note.authorName }}{{ note.fromLimeira ? ' (Limeira)' : '' }} ·
        {{ formatDate(note.createdAt) }}
        <template v-if="note.deadline && note.status !== 'closed'">
          · resposta {{ describeDeadline(note.deadline) }}</template
        >
      </TypographyText>

      <ul v-if="note.replies.length > 0" class="flex flex-col gap-2 border-l pl-3">
        <li v-for="reply in note.replies" :key="reply.ord" class="flex flex-col gap-0.5">
          <TypographyText size="sm">{{ reply.text }}</TypographyText>
          <TypographyText size="caption" tone="muted">
            {{ reply.authorName }}{{ reply.side === 'limeira' ? ' (Limeira)' : '' }} ·
            {{ formatDate(reply.at) }}
          </TypographyText>
        </li>
      </ul>

      <div v-if="isReplying" class="flex flex-col gap-2">
        <Textarea
          v-model="replyText"
          rows="3"
          :placeholder="
            note.actions.address ? 'Conte o que foi ajustado' : 'Escreva a sua resposta'
          "
          aria-label="Resposta"
        />
        <div class="flex gap-2">
          <Button size="sm" :disabled="pending || !replyText.trim()" @click="send">Enviar</Button>
          <Button size="sm" variant="ghost" @click="isReplying = false">Cancelar</Button>
        </div>
      </div>
      <div
        v-else-if="note.actions.reply || note.actions.address || note.actions.close"
        class="flex flex-wrap gap-2"
      >
        <Button v-if="note.actions.reply" size="sm" variant="outline" @click="isReplying = true"
          >Responder</Button
        >
        <Button v-if="note.actions.address" size="sm" variant="outline" @click="isReplying = true"
          >Marcar como atendida</Button
        >
        <Button
          v-if="note.actions.close"
          size="sm"
          :disabled="pending"
          @click="emit('close', note.id)"
        >
          {{ note.actions.confer ? 'Conferi, pode encerrar' : 'Encerrar nota' }}
        </Button>
      </div>
    </CardContent>
  </Card>
</template>
