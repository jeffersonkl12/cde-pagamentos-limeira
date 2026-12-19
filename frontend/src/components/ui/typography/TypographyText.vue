<script setup lang="ts">
import { cn } from 'cn'
import type { PrimitiveProps } from 'reka-ui'
import { Primitive } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import type { TextVariants } from '.'
import { textVariants } from '.'

interface Props extends PrimitiveProps {
  size?: TextVariants['size']
  tone?: TextVariants['tone']
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  as: 'p',
})
</script>

<template>
  <Primitive
    data-slot="typography-text"
    :as="as"
    :as-child="asChild"
    :class="cn(textVariants({ size, tone }), props.class)"
  >
    <slot />
  </Primitive>
</template>
