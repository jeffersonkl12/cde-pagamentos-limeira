<script setup lang="ts">
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import { ToggleGroup, ToggleGroupItem } from '@components/ui/toggle-group'
import { PROJECT_ROLE, PROJECT_ROLE_LABEL } from '@constants/access.constants'
import type { ProjectChoice, RoleMark } from '@typings/people-view.types'
import { computed } from 'vue'

/** What the person does in each project of the company. */
const props = defineProps<{
  projects: readonly ProjectChoice[]
  /** A master sees every project: "Sem acesso" is not offered. */
  isMaster: boolean
  warning: (coordinator: string) => string
}>()
const marks = defineModel<Record<string, RoleMark>>({ required: true })

const options = computed<{ value: RoleMark; label: string }[]>(() => {
  const list: { value: RoleMark; label: string }[] = [
    { value: PROJECT_ROLE.coord, label: PROJECT_ROLE_LABEL.coord },
    { value: PROJECT_ROLE.ver, label: PROJECT_ROLE_LABEL.ver },
  ]
  return props.isMaster ? list : [...list, { value: 'none', label: 'Sem acesso' }]
})

function choose(projectId: string, value: unknown): void {
  // Pressing the current choice again would leave the project with none.
  const chosen = options.value.find((option) => option.value === value)
  if (chosen) marks.value = { ...marks.value, [projectId]: chosen.value }
}
</script>

<template>
  <QuestionLabel text="Projetos" />
  <ul>
    <li
      v-for="project in projects"
      :key="project.id"
      class="flex flex-wrap items-center justify-between gap-2.5 border-t py-2"
    >
      <span>
        <span class="block body-sm font-bold">{{ project.worksite }}</span>
        <span class="block caption text-muted-foreground">
          {{ project.location }} ·
          <template v-if="project.otherCoordinator">
            coordenador atual: {{ project.otherCoordinator }}
          </template>
          <template v-else-if="project.hasNoCoordinator">
            <span class="font-bold text-primary">sem coordenador</span>
          </template>
          <template v-else>coordenador</template>
        </span>
      </span>
      <ToggleGroup
        type="single"
        :spacing="0.5"
        :model-value="marks[project.id]"
        :aria-label="`Papel em ${project.worksite}`"
        @update:model-value="choose(project.id, $event)"
      >
        <ToggleGroupItem
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          :disabled="project.isCoordinator && option.value !== PROJECT_ROLE.coord"
          class="body-sm font-bold text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs"
        >
          {{ option.label }}
        </ToggleGroupItem>
      </ToggleGroup>
      <p
        v-if="project.otherCoordinator && marks[project.id] === PROJECT_ROLE.coord"
        class="basis-full bg-highlight px-2.5 py-2 caption"
      >
        {{ warning(project.otherCoordinator) }}
      </p>
    </li>
  </ul>
  <p class="caption text-muted-foreground">
    <b>Coordenador</b> — um por projeto — faz notas e comentários, aprova etapas, decide e pede
    ajustes. <b>Visualização</b> acompanha e baixa os arquivos.
    <template v-if="projects.some((project) => project.isCoordinator)">
      Para trocar o coordenador, indique outra pessoa como Coordenador no projeto.
    </template>
  </p>
</template>
