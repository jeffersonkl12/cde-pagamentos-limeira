<script setup lang="ts">
/** The numbered notes beside a client form. */
defineProps<{ title: string; notes: readonly string[] }>()
</script>

<template>
  <aside :aria-label="title" class="sticky top-18 rounded-sm border bg-card p-5">
    <h3 class="mb-3 button-text font-bold">{{ title }}</h3>
    <div v-for="(note, index) in notes" :key="note" class="flex flex-col border-t py-3.5 body-sm">
      <span class="caption text-muted-foreground">{{ index + 1 }}</span>
      <b>{{ note }}</b>
    </div>
  </aside>
</template>
