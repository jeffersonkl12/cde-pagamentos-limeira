<script setup lang="ts">
/** What never changes after registration. */
defineProps<{ title: string; name: string; detail?: string }>()
</script>

<template>
  <p class="flex flex-col gap-0.5">
    <span class="caption text-muted-foreground uppercase">{{ title }}</span>
    <b class="body-sm">{{ name }}</b>
    <span v-if="detail" class="caption break-all text-muted-foreground">{{ detail }}</span>
  </p>
</template>
