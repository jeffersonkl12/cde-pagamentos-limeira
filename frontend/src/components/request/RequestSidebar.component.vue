<script setup lang="ts">
import type { RequestSummaryRow } from '@typings/request.types'

defineProps<{ rows: readonly RequestSummaryRow[]; sender: string }>()
</script>

<template>
  <aside aria-label="Seu pedido" class="sticky top-18 rounded-sm border bg-card p-5">
    <h3 class="mb-3 button-text font-bold">Seu pedido</h3>
    <div v-for="row in rows" :key="row.label" class="flex flex-col border-t py-2 body-sm">
      <span class="caption text-muted-foreground">{{ row.label }}</span>
      <span v-if="row.value" class="font-bold wrap-break-word">{{ row.value }}</span>
      <span v-else class="text-faint">—</span>
    </div>
    <p class="mt-3 caption text-muted-foreground">Enviado por {{ sender }}</p>
  </aside>
</template>
