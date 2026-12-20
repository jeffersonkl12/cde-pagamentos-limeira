<script setup lang="ts">
import { RadioGroup, RadioGroupItem } from '@components/ui/radio-group'
import { TypographyText } from '@components/ui/typography'
import { PLAN, PLAN_DESCRIPTION, type Plan } from '@constants/phase.constants'
import type { PricePerM2Cents } from '@typings/proposal.types'
import { formatCents } from '@utils/format.utils'
import { cn } from 'cn'

defineProps<{ prices: PricePerM2Cents; areaM2: number; showValues: boolean }>()
const plan = defineModel<Plan>({ required: true })

const plans = Object.values(PLAN)
</script>

<template>
  <RadioGroup v-model="plan" class="grid gap-3 sm:grid-cols-3">
    <label
      v-for="item in plans"
      :key="item"
      :for="`plan-${item}`"
      :class="
        cn(
          'flex cursor-pointer flex-col gap-2 rounded-lg border bg-background p-4 transition-colors hover:border-ring',
          plan === item && 'border-brand bg-brand/8',
        )
      "
    >
      <span class="flex items-center justify-between gap-2">
        <TypographyText as="span" class="font-semibold">{{ item }}</TypographyText>
        <RadioGroupItem :id="`plan-${item}`" :value="item" />
      </span>
      <TypographyText as="span" size="sm" tone="muted">{{ PLAN_DESCRIPTION[item] }}</TypographyText>
      <template v-if="showValues">
        <TypographyText as="span" class="font-semibold">{{
          formatCents(prices[item] * areaM2)
        }}</TypographyText>
        <TypographyText as="span" size="caption" tone="muted"
          >{{ formatCents(prices[item]) }} por m²</TypographyText
        >
      </template>
    </label>
  </RadioGroup>
</template>
