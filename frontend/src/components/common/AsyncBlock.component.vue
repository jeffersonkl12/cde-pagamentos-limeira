<script setup lang="ts">
import { Alert, AlertDescription, AlertTitle } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@components/ui/empty'
import { Skeleton } from '@components/ui/skeleton'
import { InboxIcon, TriangleAlertIcon } from '@lucide/vue'

withDefaults(
  defineProps<{
    isLoading: boolean
    error: string | null
    isEmpty?: boolean
    emptyTitle?: string
    emptyText?: string
    /** How many skeleton blocks to draw while loading. */
    skeletons?: number
  }>(),
  { isEmpty: false, emptyTitle: 'Nada por aqui ainda', emptyText: '', skeletons: 3 },
)

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="isLoading" class="flex flex-col gap-3" aria-busy="true">
    <Skeleton v-for="index in skeletons" :key="index" class="h-24 w-full" />
  </div>
  <Alert v-else-if="error" variant="destructive">
    <TriangleAlertIcon />
    <AlertTitle>Não foi possível carregar</AlertTitle>
    <AlertDescription>
      <p>{{ error }}</p>
      <Button class="mt-2" size="sm" variant="outline" @click="emit('retry')"
        >Tentar de novo</Button
      >
    </AlertDescription>
  </Alert>
  <Empty v-else-if="isEmpty" class="border border-dashed bg-card">
    <EmptyHeader>
      <EmptyMedia variant="icon"><InboxIcon /></EmptyMedia>
      <EmptyTitle>{{ emptyTitle }}</EmptyTitle>
      <EmptyDescription v-if="emptyText">{{ emptyText }}</EmptyDescription>
    </EmptyHeader>
    <slot name="empty-action" />
  </Empty>
  <slot v-else />
</template>
