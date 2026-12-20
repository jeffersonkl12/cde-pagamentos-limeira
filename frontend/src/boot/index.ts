import { bootLenis } from '@boot/lenis.boot'
import { bootPinia } from '@boot/pinia.boot'
import { bootRouter } from '@boot/router.boot'
import type { App } from 'vue'

// Order matters: each step may depend on the ones above it (the router guard reads the Pinia store).
const bootSteps = [bootPinia, bootLenis, bootRouter]

export function boot(app: App): void {
  for (const bootStep of bootSteps) bootStep(app)
}
