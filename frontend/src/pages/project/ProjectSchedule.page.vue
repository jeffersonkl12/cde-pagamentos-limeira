<script setup lang="ts">
import ProjectSchedule from '@sections/project/ProjectSchedule.section.vue'

defineProps<{ projectId: string }>()
</script>

<template>
  <ProjectSchedule :project-id="projectId" />
</template>
