import { onSessionExpired } from '@boot/http.boot'
import { router } from '@router/index'
import { useSessionStore } from '@stores/session.store'
import type { App } from 'vue'

export function bootRouter(app: App): void {
  app.use(router)
  onSessionExpired(() => {
    const session = useSessionStore()
    // Nobody signed in yet: the router guard already handles that case.
    if (!session.me) return
    session.setMe(null)
    router.push({ name: 'login', query: { next: router.currentRoute.value.fullPath } })
  })
}
