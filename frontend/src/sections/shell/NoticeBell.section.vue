<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import NoticeList from '@components/notice/NoticeList.component.vue'
import { Button } from '@components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@components/ui/popover'
import { TypographyText } from '@components/ui/typography'
import { useNotices } from '@composables/notices.composable'
import { BellIcon } from '@lucide/vue'
import type { Notice } from '@typings/notice.types'
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

const router = useRouter()
const open = ref(false)
const { notices, unreadCount, isFirstLoad, errorMessage, reload, markRead, markAllRead } =
  useNotices()

async function openNotice(notice: Notice): Promise<void> {
  open.value = false
  await markRead(notice.id)
  await router.push(notice.path)
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button variant="inverse" size="icon" class="relative" aria-label="Notificações">
        <BellIcon class="size-5" />
        <span
          v-if="unreadCount > 0"
          class="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-md bg-card px-1 caption font-bold text-primary ring-2 ring-primary/35"
        >
          {{ unreadCount }}
        </span>
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" class="w-95 max-w-[calc(100vw-1.5rem)] overflow-hidden p-0">
      <div class="flex items-center justify-between gap-2 border-b px-4 py-3.5">
        <TypographyText class="font-bold">Notificações</TypographyText>
        <Button v-if="unreadCount > 0" variant="ghost" size="sm" @click="markAllRead()">
          Marcar todas como lidas
        </Button>
      </div>
      <div class="max-h-[min(26.25rem,70vh)] overflow-y-auto">
        <AsyncBlock
          :is-loading="isFirstLoad"
          :error="errorMessage"
          :is-empty="notices.length === 0"
          empty-title="Nenhuma notificação"
          empty-text="Quando algo precisar da sua atenção, ele aparece aqui."
          :skeletons="2"
          @retry="reload"
        >
          <NoticeList :notices="notices.slice(0, 6)" @open="openNotice" />
        </AsyncBlock>
      </div>
      <div class="border-t p-2 text-center">
        <Button as-child variant="link" size="sm" @click="open = false">
          <RouterLink to="/avisos">Ver todas</RouterLink>
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
