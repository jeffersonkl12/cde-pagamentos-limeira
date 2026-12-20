<script setup lang="ts">
import { TypographySubtitle, TypographyText, TypographyTitle } from '@components/ui/typography'
import { ArrowLeftIcon } from '@lucide/vue'
import { RouterLink } from 'vue-router'

defineProps<{
  title: string
  subtitle?: string
  /** Where "Voltar" goes, with its label. */
  backTo?: string
  backLabel?: string
}>()
</script>

<template>
  <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div class="flex min-w-0 flex-col gap-1">
      <RouterLink
        v-if="backTo"
        :to="backTo"
        class="flex w-fit items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeftIcon class="size-4" />
        <TypographyText as="span" size="sm" tone="muted">{{
          backLabel ?? 'Voltar'
        }}</TypographyText>
      </RouterLink>
      <slot name="eyebrow" />
      <TypographyTitle as="h1" size="lg">{{ title }}</TypographyTitle>
      <TypographySubtitle v-if="subtitle" size="md">{{ subtitle }}</TypographySubtitle>
    </div>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-2">
      <slot />
    </div>
  </header>
</template>
