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
        class="flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-background"
        :class="notice.read ? '' : 'bg-brand/6'"
        @click="emit('open', notice)"
      >
        <span
          class="mt-0.5 flex size-5.5 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground"
        >
          <component :is="icons[notice.kind]" class="size-3" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <TypographyText as="span" size="sm" class="font-bold">{{ notice.title }}</TypographyText>
          <TypographyText as="span" size="sm" tone="muted">{{ notice.body }}</TypographyText>
          <TypographyText as="span" size="caption" tone="muted">{{
            formatDateTime(notice.createdAt)
          }}</TypographyText>
        </span>
        <span v-if="!notice.read" class="sr-only">Não lida</span>
      </button>
    </li>
  </ul>
</template>
