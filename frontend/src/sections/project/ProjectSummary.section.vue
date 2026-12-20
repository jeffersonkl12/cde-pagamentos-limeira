<script setup lang="ts">
import ActivityList from '@components/project/ActivityList.component.vue'
import PhaseOverview from '@components/project/PhaseOverview.component.vue'
import ProjectFacts from '@components/project/ProjectFacts.component.vue'
import { Alert, AlertDescription } from '@components/ui/alert'
import { usePermissions } from '@composables/permissions.composable'
import { useCurrentProject } from '@composables/project.composable'
import { useProjectLog } from '@composables/project-summary.composable'
import type { Phase } from '@constants/phase.constants'
import { getCurrentPhase } from '@utils/project.utils'
import { computed, toRef } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{ projectId: string }>()
const router = useRouter()
const { project } = useCurrentProject()
const { canSeeValues } = usePermissions()
const { entries } = useProjectLog(toRef(props, 'projectId'))

const currentPhase = computed(() => (project.value ? getCurrentPhase(project.value.phases) : null))
const currentStatus = computed(
  () =>
    project.value?.phases.find((item) => item.phase === currentPhase.value)?.status ?? 'available',
)
const plannedEnd = computed(() => project.value?.stages.at(-1)?.endOn ?? null)

function openPhase(phase: Phase): void {
  router.push(`/projetos/${props.projectId}/etapas/${phase}`)
}
</script>

<template>
  <div v-if="project" class="flex flex-col gap-4">
    <PhaseOverview
      v-if="currentPhase"
      :phase="currentPhase"
      :status="currentStatus"
      @open="openPhase"
    />
    <Alert v-else>
      <AlertDescription
        >Todas as etapas foram concluídas. Obrigado por confiar na Limeira
        Engenharia!</AlertDescription
      >
    </Alert>
    <ProjectFacts :project="project" :show-value="canSeeValues" :planned-end="plannedEnd" />
    <ActivityList :entries="entries.slice(0, 6)" />
  </div>
</template>
