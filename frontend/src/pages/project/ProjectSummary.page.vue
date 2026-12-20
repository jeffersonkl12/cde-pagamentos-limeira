<script setup lang="ts">
import ProjectSummary from '@sections/project/ProjectSummary.section.vue'

defineProps<{ projectId: string }>()
</script>

<template>
  <ProjectSummary :project-id="projectId" />
</template>
