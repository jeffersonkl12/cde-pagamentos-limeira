<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { DownloadIcon, UploadIcon } from '@lucide/vue'
import type { SheetSetView } from '@typings/project-view.types'

defineProps<{ sets: SheetSetView[]; canComment: boolean }>()
const emit = defineEmits<{ comment: [sheetCode: string]; act: [set: SheetSetView] }>()

/** The left border of each discipline, as in the prototype. */
const BORDERS: Record<string, string> = {
  ARQ: 'border-l-primary',
  EST: 'border-l-brand',
  HID: 'border-l-foreground',
  ELE: 'border-l-faint',
}

/** The api knows the sheet by the code without the project number. */
function sheetCode(code: string): string {
  return code.slice(code.indexOf('-') + 1)
}
</script>

<template>
  <section class="flex flex-col gap-3">
    <TypographyTitle as="h3" size="sm">Pranchas por disciplina</TypographyTitle>
    <article
      v-for="set in sets"
      :key="set.discipline"
      class="flex flex-col gap-2 rounded-sm border border-l-6 border-border p-4"
      :class="BORDERS[set.discipline]"
    >
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex flex-col gap-0.5">
          <h4 class="body-sm font-bold">{{ set.name }}</h4>
          <span class="caption text-muted-foreground">{{ set.meta }}</span>
          <span v-if="set.declaration" class="caption text-muted-foreground">{{
            set.declaration
          }}</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button v-if="set.zipHref" as-child variant="outline" size="sm">
            <a :href="set.zipHref" download><DownloadIcon />Baixar (.zip)</a>
          </Button>
          <Button
            v-if="set.action"
            size="sm"
            :disabled="!!set.action.blockedReason"
            :aria-label="`${set.action.label}: ${set.name}`"
            @click="emit('act', set)"
          >
            <UploadIcon />{{ set.action.label }}
          </Button>
        </div>
      </div>
      <span v-if="set.action?.blockedReason" class="caption text-muted-foreground">{{
        set.action.blockedReason
      }}</span>
      <details v-if="set.sheets.length">
        <summary class="cursor-pointer body-sm font-bold">
          {{ set.sheets.length === 1 ? 'Ver a prancha' : `Ver as ${set.sheets.length} pranchas` }}
        </summary>
        <ul class="mt-2 flex flex-col divide-y divide-border">
          <li
            v-for="sheet in set.sheets"
            :key="sheet.code"
            class="flex flex-wrap items-center gap-2 py-2"
          >
            <div class="flex min-w-0 flex-1 basis-52 flex-col">
              <span class="body-sm">{{ sheet.title }}</span>
              <span class="caption break-all text-muted-foreground">{{ sheet.code }}</span>
            </div>
            <span v-if="sheet.notes" class="caption font-bold text-primary">
              {{ sheet.notes }} {{ sheet.notes === 1 ? 'comentário' : 'comentários' }}
            </span>
            <Button
              v-if="canComment"
              variant="ghost"
              size="sm"
              @click="emit('comment', sheetCode(sheet.code))"
            >
              Comentar
            </Button>
            <Button v-if="sheet.href" as-child variant="outline" size="sm">
              <a :href="sheet.href" target="_blank" rel="noopener">Abrir</a>
            </Button>
          </li>
        </ul>
      </details>
      <details v-if="set.history.length" class="caption text-muted-foreground">
        <summary class="cursor-pointer">Revisões anteriores ({{ set.history.length }})</summary>
        <ul class="mt-1 flex flex-col gap-1">
          <li v-for="old in set.history" :key="old.href">
            <a :href="old.href" download class="underline underline-offset-4">{{ old.label }}</a>
          </li>
        </ul>
      </details>
    </article>
    <TypographyText size="caption" tone="muted"
      >Cada arquivo baixado leva a revisão no nome.</TypographyText
    >
  </section>
</template>
