<script setup lang="ts">
import type { Phase } from '@constants/phase.constants'
import PhaseHeader from '@sections/project/PhaseHeader.section.vue'
import PhaseWorkspace from '@sections/project/PhaseWorkspace.section.vue'

defineProps<{ projectId: string; phase: Phase }>()
</script>

<template>
  <PhaseHeader :project-id="projectId" :phase="phase" />
  <PhaseWorkspace :project-id="projectId" :phase="phase" />
</template>
