<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ProjectCard from '@components/project/ProjectCard.component.vue'
import { Input } from '@components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@components/ui/tabs'
import { useCurrentUser } from '@composables/current-user.composable'
import { PROJECT_FILTER, useProjectList } from '@composables/project-list.composable'
import { SearchIcon } from '@lucide/vue'

const { visible, counts, query, filter, isFirstLoad, errorMessage, reload } = useProjectList()
const { isTeam } = useCurrentUser()

function setFilter(value: string | number): void {
  const next = Object.values(PROJECT_FILTER).find((item) => item === value)
  if (next) filter.value = next
}
</script>

<template>
  <section class="flex flex-col gap-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <Tabs :model-value="filter" @update:model-value="setFilter">
        <TabsList>
          <TabsTrigger :value="PROJECT_FILTER.active"
            >Em andamento ({{ counts.active }})</TabsTrigger
          >
          <TabsTrigger :value="PROJECT_FILTER.done">Concluídos ({{ counts.done }})</TabsTrigger>
          <TabsTrigger v-if="counts.cancelled > 0" :value="PROJECT_FILTER.cancelled">
            Cancelados ({{ counts.cancelled }})
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div class="relative w-full sm:max-w-xs">
        <SearchIcon
          class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          v-model="query"
          class="pl-9"
          placeholder="Buscar por obra, cidade ou número"
          aria-label="Buscar projetos"
        />
      </div>
    </div>
    <AsyncBlock
      :is-loading="isFirstLoad"
      :error="errorMessage"
      :is-empty="visible.length === 0"
      empty-title="Nenhum projeto encontrado"
      empty-text="Mude o filtro ou a busca para ver outros projetos."
      @retry="reload"
    >
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ProjectCard
          v-for="project in visible"
          :key="project.id"
          :project="project"
          :show-client="isTeam"
        />
      </div>
    </AsyncBlock>
  </section>
</template>
