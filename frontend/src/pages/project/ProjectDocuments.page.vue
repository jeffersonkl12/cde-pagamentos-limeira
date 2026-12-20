<script setup lang="ts">
import ProjectDocuments from '@sections/project/ProjectDocuments.section.vue'

defineProps<{ projectId: string }>()
</script>

<template>
  <ProjectDocuments :project-id="projectId" />
</template>
