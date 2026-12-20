<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import type { StatusView } from '@constants/status.constants'

defineProps<{ view: StatusView }>()
</script>

<template>
  <Badge :variant="view.tone">{{ view.label }}</Badge>
</template>
