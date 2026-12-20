<script setup lang="ts">
import StatusBadge from '@components/common/StatusBadge.component.vue'
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import {
  INSTALLMENT_STATUS,
  INSTALLMENT_STATUS_VIEW,
  MILESTONE_LABEL,
} from '@constants/status.constants'
import type { Milestone } from '@typings/finance.types'
import { formatDate } from '@utils/date.utils'
import { formatCents } from '@utils/format.utils'

const props = defineProps<{
  worksite: string
  clientName: string
  items: Milestone[]
  isTeam: boolean
  showValues: boolean
}>()
const emit = defineEmits<{ select: [n: number] }>()

const NEEDS_ATTENTION: string[] = [
  INSTALLMENT_STATUS.charged,
  INSTALLMENT_STATUS.overdue,
  INSTALLMENT_STATUS.receiptReturned,
]

/** Only the client is asked to pay; the team just reviews. */
function isPayable(status: string): boolean {
  return !props.isTeam && NEEDS_ATTENTION.includes(status)
}
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>{{ worksite }}</CardTitle>
      <CardDescription v-if="isTeam">{{ clientName }}</CardDescription>
    </CardHeader>
    <CardContent>
      <ul class="flex flex-col divide-y">
        <li
          v-for="item in items"
          :key="item.n"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <div class="flex min-w-0 flex-col gap-0.5">
            <TypographyText class="font-semibold"
              >Parcela {{ item.n }} · {{ MILESTONE_LABEL[item.milestone] }}</TypographyText
            >
            <TypographyText size="sm" tone="muted">
              <template v-if="showValues && item.valueCents !== null"
                >{{ formatCents(item.valueCents) }} ({{ item.percentage }}%)</template
              >
              <template v-else>{{ item.percentage }}% do contrato</template>
              <template v-if="item.paidAt"> · paga em {{ formatDate(item.paidAt) }}</template>
              <template v-else-if="item.dueOn"> · vence em {{ formatDate(item.dueOn) }}</template>
            </TypographyText>
          </div>
          <div class="flex items-center gap-2">
            <StatusBadge :view="INSTALLMENT_STATUS_VIEW[item.status]" />
            <Button
              size="sm"
              :variant="isPayable(item.status) ? 'default' : 'outline'"
              @click="emit('select', item.n)"
            >
              {{ isPayable(item.status) ? 'Como pagar' : 'Ver detalhes' }}
            </Button>
          </div>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
