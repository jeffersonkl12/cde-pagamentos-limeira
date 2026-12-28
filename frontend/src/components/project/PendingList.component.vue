<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import type { PendingBox, PendingLine } from '@typings/project-view.types'

defineProps<{ box: PendingBox }>()
const emit = defineEmits<{ open: [target: NonNullable<PendingLine['target']>] }>()
</script>

<template>
  <section class="rounded-sm border-l-4 border-brand bg-turn">
    <div class="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
      <TypographyTitle as="h2" size="sm">{{ box.title }}</TypographyTitle>
      <TypographyText size="caption" :tone="box.isLate ? 'destructive' : 'muted'">{{
        box.isLate ? 'projeto fora do prazo' : 'projeto no prazo — a falta de resposta pode atrasar'
      }}</TypographyText>
    </div>
    <ul class="flex flex-col divide-y divide-turn-border px-4 pt-2 pb-1">
      <li v-for="line in box.lines" :key="line.key" class="flex flex-wrap items-center gap-3 py-3">
        <div class="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
          <span class="eyebrow text-muted-foreground">{{ line.kind }}</span>
          <span class="body-sm font-bold">{{ line.text }}</span>
          <span v-if="line.deadline" class="caption text-muted-foreground">{{
            line.deadline
          }}</span>
        </div>
        <span
          v-if="line.isUrgent"
          class="rounded-full bg-primary px-2 py-0.5 caption font-bold text-primary-foreground"
          >Urgente</span
        >
        <Button v-if="line.target" variant="outline" size="sm" @click="emit('open', line.target)"
          >Abrir</Button
        >
      </li>
    </ul>
  </section>
</template>
