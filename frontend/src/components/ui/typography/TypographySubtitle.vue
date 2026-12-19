<script setup lang="ts">
import { cn } from 'cn'
import type { PrimitiveProps } from 'reka-ui'
import { Primitive } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import type { SubtitleVariants } from '.'
import { subtitleVariants } from '.'

interface Props extends PrimitiveProps {
  size?: SubtitleVariants['size']
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  as: 'p',
})
</script>

<template>
  <Primitive
    data-slot="typography-subtitle"
    :as="as"
    :as-child="asChild"
    :class="cn(subtitleVariants({ size }), props.class)"
  >
    <slot />
  </Primitive>
</template>
