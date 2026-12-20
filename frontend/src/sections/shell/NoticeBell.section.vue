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
      <Button variant="ghost" size="icon" class="relative" aria-label="Avisos">
        <BellIcon />
        <span
          v-if="unreadCount > 0"
          class="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-brand text-brand-foreground"
        >
          <span class="caption">{{ unreadCount }}</span>
        </span>
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" class="w-[min(24rem,calc(100vw-2rem))] p-0">
      <div class="flex items-center justify-between gap-2 border-b p-3">
        <TypographyText class="font-semibold">Avisos</TypographyText>
        <Button v-if="unreadCount > 0" variant="ghost" size="sm" @click="markAllRead()">
          Marcar todos como lidos
        </Button>
      </div>
      <div class="max-h-[24rem] overflow-y-auto">
        <AsyncBlock
          :is-loading="isFirstLoad"
          :error="errorMessage"
          :is-empty="notices.length === 0"
          empty-title="Nenhum aviso"
          empty-text="Quando algo precisar da sua atenção, ele aparece aqui."
          :skeletons="2"
          @retry="reload"
        >
          <NoticeList :notices="notices.slice(0, 6)" @open="openNotice" />
        </AsyncBlock>
      </div>
      <div class="border-t p-2 text-center">
        <Button as-child variant="link" size="sm" @click="open = false">
          <RouterLink to="/avisos">Ver todos os avisos</RouterLink>
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
