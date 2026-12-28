<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import type { ContactView } from '@typings/project-view.types'

defineProps<{ contact: ContactView }>()
</script>

<template>
  <section class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
    <div class="flex flex-col">
      <TypographyTitle as="h2" size="sm">{{ contact.title }}</TypographyTitle>
      <TypographyText size="sm" tone="muted">{{ contact.text }}</TypographyText>
    </div>
    <div class="flex flex-wrap gap-2">
      <Button v-if="contact.whatsapp" as-child variant="outline">
        <a :href="contact.whatsapp" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </Button>
      <Button v-if="contact.email" as-child variant="outline">
        <a :href="contact.email">E-mail</a>
      </Button>
    </div>
  </section>
</template>
