<script setup lang="ts">
import { Card, CardContent, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import type { LogEntry } from '@typings/project.types'
import { formatDate } from '@utils/date.utils'

defineProps<{ entries: LogEntry[] }>()
</script>

<template>
  <Card>
    <CardHeader><CardTitle>Últimas atualizações</CardTitle></CardHeader>
    <CardContent>
      <TypographyText v-if="entries.length === 0" tone="muted"
        >Ainda não há atualizações neste projeto.</TypographyText
      >
      <ol v-else class="flex flex-col gap-4 border-l pl-4">
        <li v-for="entry in entries" :key="entry.id" class="relative flex flex-col gap-0.5">
          <span
            class="absolute top-1.5 -left-[1.3125rem] size-2 rounded-full bg-brand"
            aria-hidden="true"
          />
          <TypographyText size="sm">{{ entry.text }}</TypographyText>
          <TypographyText size="caption" tone="muted"
            >{{ formatDate(entry.at) }} · {{ entry.actor }}</TypographyText
          >
        </li>
      </ol>
    </CardContent>
  </Card>
</template>
