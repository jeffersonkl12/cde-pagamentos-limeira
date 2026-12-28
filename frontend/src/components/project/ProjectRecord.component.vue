<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@components/ui/collapsible'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { ChevronDownIcon, DownloadIcon } from '@lucide/vue'
import type { LogLine } from '@typings/project-view.types'

defineProps<{
  lines: LogLine[]
  /** How many lines the whole record has, before the filter. */
  total: number
  filtered: number
  latest: LogLine | null
  isTeam: boolean
  fileUrl: string | undefined
  fileName: string
}>()
const filter = defineModel<'all' | 'limeira' | 'client'>('filter', { required: true })
</script>

<template>
  <Collapsible class="group rounded-sm bg-card p-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-1 basis-60 flex-col">
        <TypographyTitle as="h2" size="sm">Registro do projeto</TypographyTitle>
        <TypographyText size="caption" tone="muted" class="truncate">{{
          latest ? `${latest.at} · ${latest.who}: ${latest.text}` : 'Nenhum registro ainda.'
        }}</TypographyText>
      </div>
      <CollapsibleTrigger as-child>
        <Button variant="outline" size="sm">
          Ver registro ({{ total }})
          <ChevronDownIcon class="transition-transform group-data-[state=open]:rotate-180" />
        </Button>
      </CollapsibleTrigger>
    </div>
    <CollapsibleContent class="flex flex-col gap-3 pt-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <fieldset class="flex flex-wrap gap-2" aria-label="Filtrar o registro">
          <Button
            variant="chip"
            size="chip"
            :aria-pressed="filter === 'all'"
            @click="filter = 'all'"
            >Tudo</Button
          >
          <Button
            variant="chip"
            size="chip"
            :aria-pressed="filter === 'limeira'"
            @click="filter = 'limeira'"
            >Limeira</Button
          >
          <Button
            variant="chip"
            size="chip"
            :aria-pressed="filter === 'client'"
            @click="filter = 'client'"
            >{{
              isTeam ? 'Cliente' : 'Sua empresa'
            }}</Button
          >
        </fieldset>
        <Button v-if="fileUrl" as-child variant="link" size="sm">
          <a :href="fileUrl" :download="fileName"><DownloadIcon />Baixar log completo (.txt)</a>
        </Button>
      </div>
      <ol class="flex flex-col divide-y divide-border">
        <li v-for="line in lines" :key="line.id" class="grid gap-x-4 py-2 sm:grid-cols-[8rem_1fr]">
          <span class="caption text-muted-foreground">{{ line.at }}</span>
          <div class="flex min-w-0 flex-col">
            <span class="caption">
              <strong>{{ line.who }}</strong>
              <span class="ml-2 rounded-full bg-chip px-2 py-0.5">{{ line.tag }}</span>
              <span class="ml-2 text-muted-foreground">{{ line.type }}</span>
            </span>
            <span class="body-sm break-words">{{ line.text }}</span>
          </div>
        </li>
      </ol>
      <TypographyText v-if="filtered > lines.length" size="caption" tone="muted">
        Mostrando os {{ lines.length }} registros mais recentes de {{ filtered }}. O arquivo traz
        todos.
      </TypographyText>
    </CollapsibleContent>
  </Collapsible>
</template>
