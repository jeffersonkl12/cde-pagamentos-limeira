<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { CheckIcon } from '@lucide/vue'
import type { ChecklistItem } from '@typings/phase.types'
import { cn } from 'cn'

defineProps<{ items: ChecklistItem[] }>()
const emit = defineEmits<{ go: [target: ChecklistItem['target']] }>()
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>Antes de aprovar</CardTitle>
      <CardDescription
        >Confira estes passos. Quando todos estiverem marcados, a aprovação é
        liberada.</CardDescription
      >
    </CardHeader>
    <CardContent>
      <ol class="flex flex-col gap-3">
        <li v-for="(item, index) in items" :key="item.id" class="flex items-start gap-3">
          <span
            :class="
              cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full border-2',
                item.done
                  ? 'border-success bg-success text-success-foreground'
                  : 'border-border text-muted-foreground',
              )
            "
          >
            <CheckIcon v-if="item.done" class="size-4" />
            <TypographyText v-else as="span" size="caption" class="font-semibold text-current">{{
              index + 1
            }}</TypographyText>
          </span>
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <TypographyText class="font-semibold">{{ item.label }}</TypographyText>
            <TypographyText size="sm" tone="muted">{{ item.detail }}</TypographyText>
          </div>
          <Button v-if="!item.done" size="sm" variant="outline" @click="emit('go', item.target)"
            >Ver</Button
          >
        </li>
      </ol>
    </CardContent>
  </Card>
</template>
