import { bootLenis } from '@boot/lenis.boot'
import { bootPinia } from '@boot/pinia.boot'
import type { App } from 'vue'

// Order matters: each step may depend on the ones above it.
const bootSteps = [bootPinia, bootLenis]

export function boot(app: App): void {
  for (const bootStep of bootSteps) bootStep(app)
}
