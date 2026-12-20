import { router } from '@router/index'
import type { App } from 'vue'

export function bootRouter(app: App): void {
  app.use(router)
}
