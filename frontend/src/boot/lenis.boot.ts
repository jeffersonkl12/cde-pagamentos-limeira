import type { LenisOptions } from 'lenis'
import lenisPlugin from 'lenis/vue'
import type { App } from 'vue'
import 'lenis/dist/lenis.css'

export const lenisOptions: LenisOptions = {
  anchors: true,
  // Keeps dialogs, sheets, selects and scroll areas scrollable
  allowNestedScroll: true,
  // Modals lock the body with overflow: hidden, which Lenis would otherwise ignore
  prevent: () => document.body.style.overflow === 'hidden',
}

export function bootLenis(app: App): void {
  app.use(lenisPlugin)
}
