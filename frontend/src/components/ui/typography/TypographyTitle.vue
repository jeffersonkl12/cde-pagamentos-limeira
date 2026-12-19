<script setup lang="ts">
import { cn } from 'cn'
import type { PrimitiveProps } from 'reka-ui'
import { Primitive } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import type { TitleVariants } from '.'
import { titleVariants } from '.'

interface Props extends PrimitiveProps {
  size?: TitleVariants['size']
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  as: 'h2',
})
</script>

<template>
  <Primitive
    data-slot="typography-title"
    :as="as"
    :as-child="asChild"
    :class="cn(titleVariants({ size }), props.class)"
  >
    <slot />
  </Primitive>
</template>
