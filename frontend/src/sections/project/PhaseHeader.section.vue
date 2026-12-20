<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import PageHeader from '@components/common/PageHeader.component.vue'
import StageTrail from '@components/project/StageTrail.component.vue'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { useProjectLoader } from '@composables/project.composable'
import { PHASE_INFO, type Phase } from '@constants/phase.constants'
import { toRef } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{ projectId: string; phase: Phase }>()
const router = useRouter()
const { project, isFirstLoad, errorMessage, reload } = useProjectLoader(toRef(props, 'projectId'))

function openPhase(phase: Phase): void {
  router.push(`/projetos/${props.projectId}/etapas/${phase}`)
}
</script>

<template>
  <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" :skeletons="1" @retry="reload">
    <template v-if="project">
      <PageHeader
        :title="PHASE_INFO[phase].title"
        :subtitle="`${project.worksite} · ${PHASE_INFO[phase].summary}`"
        :back-to="`/projetos/${projectId}`"
        back-label="Voltar ao projeto"
      />
      <Card>
        <CardContent class="flex flex-col gap-3">
          <TypographyText size="sm" tone="muted">Todas as etapas do projeto</TypographyText>
          <StageTrail :phases="project.phases" :selected="phase" @select="openPhase" />
        </CardContent>
      </Card>
    </template>
  </AsyncBlock>
</template>
