<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ProjectCard from '@components/project/ProjectCard.component.vue'
import { Button } from '@components/ui/button'
import { TypographyTitle } from '@components/ui/typography'
import { useCurrentUser } from '@composables/current-user.composable'
import { useHomeProjects } from '@composables/home.composable'
import { RouterLink } from 'vue-router'

const { projects, isFirstLoad, errorMessage, reload } = useHomeProjects()
const { isTeam } = useCurrentUser()
</script>

<template>
  <section class="flex flex-col gap-3">
    <div class="flex items-center justify-between gap-2">
      <TypographyTitle as="h2" size="sm">{{
        isTeam ? 'Projetos em andamento' : 'Seus projetos'
      }}</TypographyTitle>
      <Button as-child variant="ghost" size="sm"
        ><RouterLink to="/projetos">Ver todos</RouterLink></Button
      >
    </div>
    <AsyncBlock
      :is-loading="isFirstLoad"
      :error="errorMessage"
      :is-empty="projects.length === 0"
      empty-title="Nenhum projeto por enquanto"
      empty-text="Quando uma proposta for aprovada e o contrato assinado, o projeto aparece aqui."
      @retry="reload"
    >
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ProjectCard
          v-for="project in projects.slice(0, 6)"
          :key="project.id"
          :project="project"
          :show-client="isTeam"
        />
      </div>
    </AsyncBlock>
  </section>
</template>
