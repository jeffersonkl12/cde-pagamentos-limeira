<script setup lang="ts">
import { READER_URL } from '@constants/reader.constants'
import { onMounted, onUnmounted, useTemplateRef } from 'vue'

defineProps<{ title: string }>()
/** The window inside the frame, so the portal can talk to it. */
const emit = defineEmits<{ frame: [target: Window | null] }>()

const element = useTemplateRef('element')
// Told as soon as the frame exists: the reader speaks before the frame's `load`.
onMounted(() => emit('frame', element.value?.contentWindow ?? null))
onUnmounted(() => emit('frame', null))
</script>

<template>
  <iframe ref="element" :src="READER_URL" :title />
</template>
