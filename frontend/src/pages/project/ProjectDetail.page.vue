<script setup lang="ts">
import ProjectHeader from '@sections/project/ProjectHeader.section.vue'
import ProjectTabs from '@sections/project/ProjectTabs.section.vue'
import { RouterView } from 'vue-router'

defineProps<{ projectId: string }>()
</script>

<template>
  <ProjectHeader :project-id="projectId" />
  <ProjectTabs :project-id="projectId" />
  <RouterView />
</template>
