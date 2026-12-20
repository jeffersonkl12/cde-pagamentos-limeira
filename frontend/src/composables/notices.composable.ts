import { useAction } from '@composables/action.composable'
import { useResource } from '@composables/resource.composable'
import { fetchNotices, markAllNoticesRead, markNoticeRead } from '@services/notice.service'
import type { Notice } from '@typings/notice.types'
import { computed } from 'vue'

const initialNotices: Notice[] = []

export function useNotices() {
  const {
    data: notices,
    isFirstLoad,
    errorMessage,
    reload,
  } = useResource(fetchNotices, initialNotices)

  const unreadCount = computed(() => notices.value.filter((notice) => !notice.read).length)

  const readOne = useAction(
    async (noticeId: string) => {
      await markNoticeRead(noticeId)
      await reload()
    },
    { toastError: false },
  )

  const readAll = useAction(async () => {
    await markAllNoticesRead()
    await reload()
  })

  return {
    notices,
    unreadCount,
    isFirstLoad,
    errorMessage,
    reload,
    markRead: readOne.run,
    markAllRead: readAll.run,
    isMarkingAll: readAll.isPending,
  }
}
