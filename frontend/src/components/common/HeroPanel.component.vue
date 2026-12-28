<script setup lang="ts">
import { TypographyTitle } from '@components/ui/typography'

/** The dark heading of a form screen; the default slot sits under the text. */
defineProps<{ kicker: string; title: string }>()
</script>

<template>
  <header
    class="flex flex-col gap-5.5 rounded-sm bg-foreground px-4.5 pt-5.5 pb-4.5 text-card sm:px-8 sm:pt-7.5 sm:pb-6"
  >
    <div>
      <p class="kicker text-brand">{{ kicker }}</p>
      <TypographyTitle as="h1" size="hero" class="mt-1 mb-2">{{ title }}</TypographyTitle>
      <p class="max-w-160 button-text text-card/80"><slot name="text" /></p>
    </div>
    <slot />
  </header>
</template>
