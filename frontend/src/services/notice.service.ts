import { clone, wait } from '@services/mocks/clock.mock'
import { db } from '@services/mocks/db.mock'
import { requireMockUser } from '@services/mocks/session.mock'
import { isTeam } from '@services/permission.service'
import type { Notice } from '@typings/notice.types'

function noticesForCurrentUser() {
  const actor = requireMockUser()
  return db.notices
    .filter((notice) =>
      isTeam(actor) ? notice.clientId === null : notice.clientId === actor.clientId,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** `GET /notices`. */
export async function fetchNotices(): Promise<Notice[]> {
  await wait(120)
  return clone(noticesForCurrentUser()).map(({ clientId: _clientId, ...notice }) => notice)
}

/** `POST /notices/{id}/read`. */
export async function markNoticeRead(noticeId: string): Promise<void> {
  const notice = db.notices.find((item) => item.id === noticeId)
  if (notice) notice.read = true
}

/** `POST /notices/read-all`. */
export async function markAllNoticesRead(): Promise<void> {
  for (const notice of noticesForCurrentUser()) notice.read = true
}
