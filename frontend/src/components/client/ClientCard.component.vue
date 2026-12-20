<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { BuildingIcon } from '@lucide/vue'
import type { Client } from '@typings/people.types'
import { formatDate } from '@utils/date.utils'
import { formatCnpj } from '@utils/format.utils'
import { RouterLink } from 'vue-router'

defineProps<{ client: Client }>()
</script>

<template>
  <Card class="transition-shadow hover:shadow-md">
    <RouterLink
      :to="`/clientes/${client.id}`"
      class="block rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <CardContent class="flex flex-col gap-2">
        <div class="flex items-start justify-between gap-2">
          <span
            class="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
            ><BuildingIcon class="size-5" /></span
          >
          <Badge v-if="!client.active" variant="muted">Inativo</Badge>
        </div>
        <TypographyTitle as="h3" size="sm">{{ client.tradeName }}</TypographyTitle>
        <TypographyText size="sm" tone="muted">{{ client.legalName }}</TypographyText>
        <TypographyText size="caption" tone="muted"
          >CNPJ {{ formatCnpj(client.cnpj) }} · {{ client.city }}</TypographyText
        >
        <TypographyText size="caption" tone="muted"
          >Cliente desde {{ formatDate(client.since) }}</TypographyText
        >
      </CardContent>
    </RouterLink>
  </Card>
</template>
