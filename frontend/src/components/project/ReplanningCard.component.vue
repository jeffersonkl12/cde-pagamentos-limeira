<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Spinner } from '@components/ui/spinner'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import type { ReplanningView } from '@typings/project-view.types'

defineProps<{ replanning: ReplanningView; pending: boolean }>()
const emit = defineEmits<{ acknowledge: [id: string] }>()
</script>

<template>
  <section class="flex flex-col gap-3 rounded-sm border border-turn-border bg-turn p-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <TypographyTitle as="h2" size="sm">{{ replanning.title }}</TypographyTitle>
      <span class="caption text-muted-foreground">{{ replanning.meta }}</span>
    </div>
    <TypographyText size="sm" class="break-words">{{ replanning.summary }}</TypographyText>
    <div class="overflow-x-auto">
      <table class="w-full text-left body-sm">
        <thead>
          <tr class="eyebrow text-muted-foreground">
            <th class="py-1 pr-3 font-bold">Etapa</th>
            <th class="py-1 pr-3 font-bold">Antes</th>
            <th class="py-1 font-bold">Agora</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-turn-border">
          <tr v-for="row in replanning.rows" :key="row.name">
            <td class="py-1.5 pr-3 font-bold">{{ row.name }}</td>
            <td class="py-1.5 pr-3 text-muted-foreground">{{ row.before }}</td>
            <td class="py-1.5">{{ row.after }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <Button
      v-if="replanning.canAcknowledge"
      class="self-start"
      :disabled="pending"
      @click="emit('acknowledge', replanning.id)"
    >
      <Spinner v-if="pending" />Estou ciente
    </Button>
  </section>
</template>
