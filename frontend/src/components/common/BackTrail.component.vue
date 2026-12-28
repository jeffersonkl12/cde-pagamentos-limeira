<script setup lang="ts">
import { Button } from '@components/ui/button'
import { ChevronLeftIcon } from '@lucide/vue'

/** The strip at the top of a screen reached from a list: the way back and where you are. */
defineProps<{ parent: string; current: string }>()
const emit = defineEmits<{ back: [] }>()
</script>

<template>
  <nav
    aria-label="Localização"
    class="sticky top-0 z-10 flex items-center gap-2.5 border-b bg-background py-2.5"
  >
    <Button
      type="button"
      variant="outline"
      class="min-h-10 gap-1.5 border-foreground pr-3.5 pl-2 body-sm hover:bg-foreground hover:text-card"
      @click="emit('back')"
    >
      <ChevronLeftIcon />
      {{ parent }}
    </Button>
    <span aria-hidden="true" class="body-lg text-faint">›</span>
    <span class="truncate body-sm font-bold">{{ current }}</span>
  </nav>
</template>
