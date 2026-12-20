<script setup lang="ts">
import ProjectNotes from '@sections/project/ProjectNotes.section.vue'

defineProps<{ projectId: string }>()
</script>

<template>
  <ProjectNotes :project-id="projectId" />
</template>
