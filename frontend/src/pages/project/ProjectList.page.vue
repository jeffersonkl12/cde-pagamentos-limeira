<script setup lang="ts">
import PageHeader from '@components/common/PageHeader.component.vue'
import ProjectGrid from '@sections/project/ProjectGrid.section.vue'
</script>

<template>
  <PageHeader
    title="Projetos"
    subtitle="Escolha um projeto para ver a etapa em que ele está e o que fazer agora."
  />
  <ProjectGrid />
</template>
