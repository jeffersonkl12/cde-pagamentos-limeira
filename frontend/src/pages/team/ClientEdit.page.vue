<script setup lang="ts">
import ClientEditor from '@sections/client/ClientEditor.section.vue'

defineProps<{ clientId: string }>()
</script>

<template>
  <ClientEditor :client-id="clientId" />
</template>
