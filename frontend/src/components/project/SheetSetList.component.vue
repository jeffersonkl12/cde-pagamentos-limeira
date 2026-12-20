<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { DISCIPLINE_LABEL } from '@constants/phase.constants'
import { CheckIcon, FileStackIcon } from '@lucide/vue'
import type { SheetSet } from '@typings/phase.types'
import { formatDate } from '@utils/date.utils'

defineProps<{ sets: SheetSet[] }>()
const emit = defineEmits<{ open: [set: SheetSet] }>()
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>Pranchas por disciplina</CardTitle>
      <CardDescription
        >Abra cada conjunto, confira e comente direto na prancha se precisar.</CardDescription
      >
    </CardHeader>
    <CardContent>
      <ul class="grid gap-3 sm:grid-cols-2">
        <li v-for="set in sets" :key="set.discipline">
          <button
            type="button"
            class="flex w-full items-start gap-3 rounded-lg border bg-background p-3 text-left transition-colors hover:border-ring"
            @click="emit('open', set)"
          >
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
            >
              <FileStackIcon class="size-5" />
            </span>
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <TypographyText as="span" class="font-semibold">{{
                DISCIPLINE_LABEL[set.discipline]
              }}</TypographyText>
              <TypographyText as="span" size="caption" tone="muted">
                {{ set.sheets.length }} pranchas · enviado em {{ formatDate(set.issuedOn) }} ·
                {{ set.responsibleName }}
              </TypographyText>
            </span>
            <Badge v-if="set.viewed" variant="success"><CheckIcon class="size-3" />Visto</Badge>
            <Badge v-else variant="muted">Não visto</Badge>
          </button>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
