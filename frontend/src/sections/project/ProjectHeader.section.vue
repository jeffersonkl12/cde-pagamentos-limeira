<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import PageHeader from '@components/common/PageHeader.component.vue'
import ReasonDialog from '@components/common/ReasonDialog.component.vue'
import PendingBanner from '@components/project/PendingBanner.component.vue'
import StageTrail from '@components/project/StageTrail.component.vue'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { useCurrentUser } from '@composables/current-user.composable'
import { usePermissions } from '@composables/permissions.composable'
import { useProjectLoader, useProjectPendings } from '@composables/project.composable'
import { useProjectCancel } from '@composables/project-cancel.composable'
import type { Phase } from '@constants/phase.constants'
import type { Task } from '@typings/task.types'
import { formatArea } from '@utils/format.utils'
import { computed, toRef } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{ projectId: string }>()
const router = useRouter()
const projectId = toRef(props, 'projectId')

const { project, isFirstLoad, errorMessage, reload } = useProjectLoader(projectId)
const { pendings } = useProjectPendings(projectId)
const { isTeam } = useCurrentUser()
const { forProject } = usePermissions()
const cancel = useProjectCancel(projectId)
const canCancel = computed(
  () =>
    isTeam.value &&
    project.value !== null &&
    !project.value.cancelled &&
    forProject(project.value).isLimeiraCoordinator,
)

const mine = computed(() => (isTeam.value ? pendings.value.limeira : pendings.value.client))
const theirs = computed(() => (isTeam.value ? pendings.value.client : pendings.value.limeira))
const theirName = computed(() =>
  isTeam.value ? (project.value?.clientName ?? 'o cliente') : 'a Limeira',
)

function openTask(task: Task): void {
  router.push(task.path)
}

function openPhase(phase: Phase): void {
  router.push(`/projetos/${props.projectId}/etapas/${phase}`)
}
</script>

<template>
  <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" :skeletons="2" @retry="reload">
    <template v-if="project">
      <PageHeader
        :title="project.worksite"
        :subtitle="`${project.location} · ${formatArea(project.areaM2)}`"
        back-to="/projetos"
        back-label="Todos os projetos"
      >
        <Badge variant="muted">Projeto {{ project.id }}</Badge>
        <Badge v-if="isTeam" variant="brand">{{ project.clientName }}</Badge>
        <Badge v-if="project.cancelled" variant="destructive">Cancelado</Badge>
        <Button v-if="canCancel" size="sm" variant="outline" @click="cancel.isOpen.value = true"
          >Cancelar projeto</Button
        >
      </PageHeader>

      <PendingBanner
        v-if="!project.cancelled"
        :mine="mine"
        :theirs="theirs"
        :their-name="theirName"
        @open="openTask"
      />

      <Card>
        <CardContent class="flex flex-col gap-3">
          <TypographyText size="sm" tone="muted">
            As 5 etapas do seu projeto. Toque numa etapa para ver os detalhes.
          </TypographyText>
          <StageTrail :phases="project.phases" @select="openPhase" />
        </CardContent>
      </Card>
    </template>
    <ReasonDialog
      v-model:open="cancel.isOpen.value"
      title="Cancelar este projeto?"
      description="O cliente é avisado e o projeto fica somente para consulta. Não dá para desfazer."
      label="Motivo do cancelamento"
      confirm-label="Cancelar projeto"
      destructive
      :pending="cancel.isPending.value"
      :error="cancel.errorMessage.value"
      @confirm="cancel.run"
    />
  </AsyncBlock>
</template>
