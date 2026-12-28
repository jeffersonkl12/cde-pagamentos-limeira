<script setup lang="ts">
import { Button } from '@components/ui/button'
import { useCarousel } from '@components/ui/carousel'
import { ChevronLeftIcon, ChevronRightIcon } from '@lucide/vue'
import { ref, watch } from 'vue'

/** Arrows and dots under a carousel; they disappear when everything fits. */
defineProps<{ itemName: string }>()

const { carouselApi, scrollPrev, scrollNext, canScrollPrev, canScrollNext } = useCarousel()

const count = ref(0)
const current = ref(0)

watch(
  carouselApi,
  (api) => {
    if (!api) return
    const update = () => {
      count.value = api.scrollSnapList().length
      current.value = api.selectedScrollSnap()
    }
    update()
    api.on('select', update).on('reInit', update)
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="count > 1" class="mt-3 flex items-center justify-center gap-3">
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      class="rounded-full"
      :aria-label="`${itemName} anterior`"
      :disabled="!canScrollPrev"
      @click="scrollPrev"
    >
      <ChevronLeftIcon />
    </Button>
    <div class="flex">
      <Button
        v-for="index in count"
        :key="index"
        type="button"
        variant="ghost"
        size="icon-xs"
        :aria-label="`Ir para ${index}`"
        :aria-current="current === index - 1"
        @click="carouselApi?.scrollTo(index - 1)"
      >
        <span
          class="h-2 rounded-full transition-all"
          :class="current === index - 1 ? 'w-5.5 bg-foreground' : 'w-2 bg-border'"
        />
      </Button>
    </div>
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      class="rounded-full"
      :aria-label="`Próximo ${itemName.toLowerCase()}`"
      :disabled="!canScrollNext"
      @click="scrollNext"
    >
      <ChevronRightIcon />
    </Button>
  </div>
</template>
