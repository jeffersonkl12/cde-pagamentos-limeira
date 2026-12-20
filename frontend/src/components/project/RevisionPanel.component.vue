<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { BoxIcon, CheckIcon, EyeIcon } from '@lucide/vue'
import type { Revision, RevisionItem } from '@typings/phase.types'
import { formatDate } from '@utils/date.utils'
import { describeRevision } from '@utils/revision.utils'
import { computed } from 'vue'

const props = defineProps<{ revision: Revision; showTechnical?: boolean }>()
const emit = defineEmits<{ open: [item: RevisionItem] }>()

const label = computed(() => describeRevision(props.revision))
</script>

<template>
  <Card>
    <CardHeader class="flex-row items-start justify-between gap-3">
      <div class="flex flex-col gap-1">
        <CardTitle>{{ label.title }}</CardTitle>
        <CardDescription>
          {{ label.detail }} · {{ formatDate(revision.sharedOn) }}
          <template v-if="showTechnical"> · código {{ revision.code }}</template>
        </CardDescription>
      </div>
      <Badge v-if="revision.forApproval && !revision.archived" variant="brand"
        >Para sua aprovação</Badge
      >
    </CardHeader>
    <CardContent>
      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <li v-for="item in revision.items" :key="item.code">
          <button
            type="button"
            class="group flex w-full flex-col gap-2 rounded-lg border bg-background p-3 text-left transition-colors hover:border-ring"
            @click="emit('open', item)"
          >
            <span
              class="relative flex aspect-[4/3] items-center justify-center rounded-md bg-muted text-muted-foreground"
            >
              <BoxIcon class="size-8" />
              <TypographyText
                as="span"
                size="caption"
                class="absolute right-2 bottom-1.5 font-semibold"
                >{{
                  item.art
                }}</TypographyText
              >
            </span>
            <span class="flex items-center justify-between gap-2">
              <TypographyText as="span" size="sm" class="font-semibold">{{
                item.name
              }}</TypographyText>
              <CheckIcon v-if="item.viewed" class="size-4 shrink-0 text-success" />
              <EyeIcon v-else class="size-4 shrink-0 text-muted-foreground" />
            </span>
            <TypographyText as="span" size="caption" tone="muted">{{
              item.viewed ? 'Você já viu' : 'Ainda não visto'
            }}</TypographyText>
          </button>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
