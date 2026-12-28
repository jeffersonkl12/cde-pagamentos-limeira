<script setup lang="ts">
import logoUrl from '@assets/limeira-logo.png'
import type { BoardProject } from '@typings/project-board.types'
import { formatDate } from '@utils/date.utils'
import { RouterLink } from 'vue-router'

/** A project inside a client's card: where it is and what Limeira still owes on it. */
defineProps<{ project: BoardProject }>()
</script>

<template>
  <RouterLink
    :to="{ name: 'project', params: { projectId: project.id } }"
    class="flex h-full overflow-hidden rounded-md border bg-card hover:border-foreground sm:flex-col"
  >
    <span
      class="flex w-26 shrink-0 items-center justify-center self-stretch overflow-hidden bg-foreground sm:aspect-16/10 sm:w-full"
    >
      <img
        v-if="project.thumbnailUrl"
        :src="project.thumbnailUrl"
        alt=""
        class="size-full object-cover"
      >
      <span v-else-if="project.hasModel" class="eyebrow text-faint">Prévia do modelo 3D</span>
      <img v-else :src="logoUrl" alt="" class="h-auto w-18 sm:h-8 sm:w-auto">
    </span>
    <span class="flex min-w-0 flex-col gap-1 px-3 pt-2.5 pb-3 caption text-muted-foreground">
      <b class="body-sm text-foreground">{{ project.id }} · {{ project.worksite }}</b>
      <span>{{ project.stageTitle }}</span>
      <span>
        Entrega final {{ project.isDelayed ? '(reprogramada)' : 'prevista' }}:
        <strong :class="project.isDelayed ? 'text-primary' : 'text-foreground'">
          {{ formatDate(project.forecastEndOn) }}
        </strong>
      </span>
      <span>Coordenador do cliente: {{ project.coordClientName ?? 'a indicar' }}</span>
      <span
        v-if="project.pauseText"
        class="mt-1 self-start rounded-full border border-foreground px-2 font-bold text-foreground"
      >
        Pausado · {{ project.pauseText }}
      </span>
      <em v-if="project.deliveryText" class="mt-1 font-bold text-primary not-italic">
        Entregas pendentes: {{ project.deliveryText }}
      </em>
    </span>
  </RouterLink>
</template>
