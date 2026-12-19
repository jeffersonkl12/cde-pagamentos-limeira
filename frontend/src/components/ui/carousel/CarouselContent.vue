<script setup lang="ts">
import type { ComponentPublicInstance } from "vue"
import type { WithClassAsProps } from "./interface"
import { cn } from "cn"
import { useCarousel } from "./useCarousel"

defineOptions({
  inheritAttrs: false,
})

const props = defineProps<WithClassAsProps>()

const { carouselRef, orientation } = useCarousel()

// A string ref is reported as unused (TS6133), so the element is assigned here
function setCarouselRef(element: Element | ComponentPublicInstance | null): void {
  carouselRef.value = element instanceof HTMLElement ? element : undefined
}
</script>

<template>
  <div
    :ref="setCarouselRef"
    data-slot="carousel-content"
    class="overflow-hidden"
  >
    <div
      :class="
        cn(
          'flex',
          orientation === 'horizontal' ? '-ml-4' : '-mt-4 flex-col',
          props.class,
        )"
      v-bind="$attrs"
    >
      <slot />
    </div>
  </div>
</template>
