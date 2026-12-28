<script setup lang="ts">
import { Button } from '@components/ui/button'
import type { RequestSummaryRow } from '@typings/request.types'

/** A whole request at a glance: in one sentence, then answer by answer. */
defineProps<{
  sentence: string
  rows: readonly RequestSummaryRow[]
  mapsHref: string
  /** Each line can be changed. */
  editable?: boolean
}>()
const emit = defineEmits<{ edit: [step: number] }>()
</script>

<template>
  <p v-if="sentence" class="rounded-md border-l-3 border-brand bg-background px-4 py-3.5 body-lg">
    {{ sentence }}
  </p>
  <dl>
    <div
      v-for="row in rows"
      :key="row.label"
      class="grid items-baseline gap-x-4 gap-y-1 border-t py-2.5 sm:grid-cols-[8.75rem_minmax(0,1fr)]"
    >
      <dt class="body-xs text-muted-foreground">{{ row.label }}</dt>
      <dd class="flex items-baseline justify-between gap-4">
        <span class="min-w-0 button-text wrap-break-word">
          {{ row.value }}
          <template v-if="row.label === 'Terreno' && mapsHref">
            ·
            <a :href="mapsHref" target="_blank" rel="noopener" class="font-bold text-primary"
              >link do Google Maps</a
            >
          </template>
        </span>
        <Button
          v-if="editable"
          type="button"
          variant="link"
          class="shrink-0 body-xs"
          :aria-label="`Alterar ${row.label.toLowerCase()}`"
          @click="emit('edit', row.step)"
        >
          Alterar
        </Button>
      </dd>
    </div>
  </dl>
</template>
