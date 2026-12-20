<script setup lang="ts">
import { TypographyText } from '@components/ui/typography'
import {
  BellIcon,
  CircleCheckIcon,
  FileTextIcon,
  FolderKanbanIcon,
  MessageSquareIcon,
  PaperclipIcon,
  WalletIcon,
} from '@lucide/vue'
import type { Notice, NoticeKind } from '@typings/notice.types'
import { formatDateTime } from '@utils/date.utils'
import type { Component } from 'vue'

defineProps<{ notices: Notice[] }>()
const emit = defineEmits<{ open: [notice: Notice] }>()

const icons: Record<NoticeKind, Component> = {
  approval: CircleCheckIcon,
  note: MessageSquareIcon,
  document: PaperclipIcon,
  payment: WalletIcon,
  proposal: FileTextIcon,
  project: FolderKanbanIcon,
  info: BellIcon,
}
</script>

<template>
  <ul class="flex flex-col divide-y">
    <li v-for="notice in notices" :key="notice.id">
      <button
        type="button"
        class="flex w-full items-start gap-3 p-3 text-left transition-colors hover:bg-muted/60"
        @click="emit('open', notice)"
      >
        <span
          class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
        >
          <component :is="icons[notice.kind]" class="size-4" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <TypographyText as="span" :class="notice.read ? '' : 'font-semibold'">{{
            notice.title
          }}</TypographyText>
          <TypographyText as="span" size="sm" tone="muted">{{ notice.body }}</TypographyText>
          <TypographyText as="span" size="caption" tone="muted">{{
            formatDateTime(notice.createdAt)
          }}</TypographyText>
        </span>
        <span v-if="!notice.read" class="mt-2 size-2 shrink-0 rounded-full bg-brand">
          <span class="sr-only">Não lido</span>
        </span>
      </button>
    </li>
  </ul>
</template>
