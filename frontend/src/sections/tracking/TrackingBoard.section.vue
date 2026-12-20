<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ProgressBars from '@components/tracking/ProgressBars.component.vue'
import TrackingTable from '@components/tracking/TrackingTable.component.vue'
import { useTracking } from '@composables/tracking.composable'
import { computed } from 'vue'

const { rows, isFirstLoad, errorMessage, reload } = useTracking()

const bars = computed(() =>
  rows.value.map((row) => ({
    id: row.project.id,
    label: row.project.worksite,
    planned: row.plannedPercent,
    actual: row.progressPercent,
  })),
)
</script>

<template>
  <AsyncBlock
    :is-loading="isFirstLoad"
    :error="errorMessage"
    :is-empty="rows.length === 0"
    empty-title="Nenhum projeto em andamento"
    empty-text="Os projetos ativos aparecem aqui, com o andamento e o prazo."
    @retry="reload"
  >
    <div class="flex flex-col gap-4">
      <ProgressBars :bars="bars" />
      <TrackingTable :rows="rows" />
    </div>
  </AsyncBlock>
</template>
