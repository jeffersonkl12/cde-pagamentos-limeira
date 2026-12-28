<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { PlusIcon } from '@lucide/vue'
import type { NoteView } from '@typings/project-view.types'

defineProps<{
  notes: NoteView[]
  title: string
  canCreate: boolean
  /** The stage has a model that opens on this device. */
  canShowInModel: boolean
}>()
const emit = defineEmits<{
  create: []
  reply: [note: NoteView]
  address: [note: NoteView]
  close: [note: NoteView]
  show: [note: NoteView]
}>()
</script>

<template>
  <section class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <TypographyTitle as="h3" size="sm">{{ title }}</TypographyTitle>
      <Button v-if="canCreate" variant="outline" size="sm" @click="emit('create')">
        <PlusIcon />Nova nota
      </Button>
    </div>
    <ul v-if="notes.length" class="flex flex-col gap-3">
      <li
        v-for="note in notes"
        :key="note.id"
        class="flex flex-col gap-2 rounded-sm border border-border p-4"
        :class="[note.isYourTurn && 'border-turn-border bg-turn', note.isClosed && 'opacity-75']"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="eyebrow text-muted-foreground">{{ note.code }} · {{ note.kind }}</span>
          <span class="caption font-bold"
            >{{ note.isYourTurn ? 'Sua vez · ' : '' }}{{ note.status }}</span
          >
        </div>
        <h4 class="body-sm font-bold break-words">{{ note.title }}</h4>
        <TypographyText v-if="note.body" size="sm" class="break-words whitespace-pre-line">{{
          note.body
        }}</TypographyText>
        <span class="caption text-muted-foreground">{{ note.meta }}</span>
        <span v-if="note.deadline" class="caption font-bold">{{ note.deadline }}</span>
        <ul v-if="note.replies.length" class="flex flex-col gap-2 border-l-2 border-border pl-3">
          <li v-for="reply in note.replies" :key="reply.key" class="flex flex-col gap-0.5">
            <span class="caption text-muted-foreground">{{ reply.author }} · {{ reply.at }}</span>
            <span class="body-sm break-words whitespace-pre-line">{{ reply.text }}</span>
          </li>
        </ul>
        <div
          v-if="
            note.canReply || note.canAddress || note.canClose || (canShowInModel && note.isOnModel)
          "
          class="flex flex-wrap gap-2"
        >
          <Button
            v-if="canShowInModel && note.isOnModel"
            variant="outline"
            size="sm"
            @click="emit('show', note)"
          >
            Ver no modelo
          </Button>
          <Button v-if="note.canReply" variant="outline" size="sm" @click="emit('reply', note)">
            Responder
          </Button>
          <Button v-if="note.canAddress" variant="outline" size="sm" @click="emit('address', note)">
            Atender na próxima revisão
          </Button>
          <Button v-if="note.canClose" variant="ghost" size="sm" @click="emit('close', note)">
            Encerrar
          </Button>
        </div>
      </li>
    </ul>
    <TypographyText v-else size="sm" tone="muted">Nenhuma nota nesta etapa.</TypographyText>
  </section>
</template>
