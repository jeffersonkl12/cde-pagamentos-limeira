<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import NoticeList from '@components/notice/NoticeList.component.vue'
import { Button } from '@components/ui/button'
import { Card } from '@components/ui/card'
import { useNotices } from '@composables/notices.composable'
import type { Notice } from '@typings/notice.types'
import { useRouter } from 'vue-router'

const router = useRouter()
const {
  notices,
  unreadCount,
  isFirstLoad,
  errorMessage,
  reload,
  markRead,
  markAllRead,
  isMarkingAll,
} = useNotices()

async function openNotice(notice: Notice): Promise<void> {
  await markRead(notice.id)
  await router.push(notice.path)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div v-if="unreadCount > 0" class="flex justify-end">
      <Button variant="outline" size="sm" :disabled="isMarkingAll" @click="markAllRead()">
        Marcar todos como lidos
      </Button>
    </div>
    <AsyncBlock
      :is-loading="isFirstLoad"
      :error="errorMessage"
      :is-empty="notices.length === 0"
      empty-title="Nenhum aviso por enquanto"
      empty-text="Quando algo precisar da sua atenção, ele aparece aqui e no sino."
      @retry="reload"
    >
      <Card class="overflow-hidden p-0">
        <NoticeList :notices="notices" @open="openNotice" />
      </Card>
    </AsyncBlock>
  </div>
</template>
