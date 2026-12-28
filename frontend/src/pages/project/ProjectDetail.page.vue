<script setup lang="ts">
import ProjectDetail from '@sections/project/ProjectDetail.section.vue'

withDefaults(defineProps<{ projectId: string; phase?: string; tab?: 'project' | 'schedule' }>(), {
  tab: 'project',
})
</script>

<template>
  <ProjectDetail :project-id="projectId" :phase="phase" :tab="tab" />
</template>
