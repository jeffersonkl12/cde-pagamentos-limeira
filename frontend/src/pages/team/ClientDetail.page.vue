<script setup lang="ts">
import ClientOverview from '@sections/client/ClientOverview.section.vue'

defineProps<{ clientId: string }>()
</script>

<template>
  <ClientOverview :client-id="clientId" />
</template>
