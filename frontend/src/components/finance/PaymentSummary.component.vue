<script setup lang="ts">
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import type { FinanceReport } from '@typings/finance.types'
import { formatCents } from '@utils/format.utils'
import { computed } from 'vue'

const props = defineProps<{ report: FinanceReport }>()

const tiles = computed(() => [
  { label: 'Total contratado', value: props.report.contractedCents, hint: 'em todos os contratos' },
  { label: 'Já pago', value: props.report.paidCents, hint: 'confirmado pela Limeira' },
  { label: 'Em aberto', value: props.report.openCents, hint: 'cobrado, aguardando pagamento' },
  { label: 'Em atraso', value: props.report.overdueCents, hint: 'passou do vencimento' },
])
</script>

<template>
  <ul class="grid grid-cols-2 gap-3 xl:grid-cols-4">
    <li v-for="tile in tiles" :key="tile.label">
      <Card class="h-full">
        <CardContent class="flex flex-col gap-1">
          <TypographyText as="span" size="sm" tone="muted">{{ tile.label }}</TypographyText>
          <TypographyTitle as="p" size="sm">{{ formatCents(tile.value) }}</TypographyTitle>
          <TypographyText as="span" size="caption" tone="muted">{{ tile.hint }}</TypographyText>
        </CardContent>
      </Card>
    </li>
  </ul>
</template>
