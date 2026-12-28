<script setup lang="ts">
import logoUrl from '@assets/limeira-logo.png'
import { Button } from '@components/ui/button'
import { Card } from '@components/ui/card'
import type { BoardProject } from '@typings/project-board.types'
import { formatDate } from '@utils/date.utils'
import { RouterLink } from 'vue-router'

defineProps<{ project: BoardProject }>()
</script>

<template>
  <Card
    class="h-full gap-0 overflow-hidden rounded-md border-border py-0 transition hover:border-foreground hover:shadow-lift sm:py-0"
  >
    <RouterLink
      :to="`/projetos/${project.id}`"
      class="flex flex-1 flex-col"
      :aria-label="`Abrir ${project.worksite} — etapa atual: ${project.stageTitle}`"
    >
      <span class="flex aspect-16/10 items-center justify-center overflow-hidden bg-foreground">
        <img
          v-if="project.thumbnailUrl"
          :src="project.thumbnailUrl"
          alt=""
          class="size-full object-cover"
        >
        <span v-else-if="project.hasModel" class="eyebrow text-faint">Prévia do modelo 3D</span>
        <img v-else :src="logoUrl" alt="" class="h-11 w-auto">
      </span>
      <span class="flex flex-col gap-1.5 px-3.5 pt-3 pb-3.5">
        <b class="button-text">{{ project.worksite }}</b>
        <span class="body-xs text-muted-foreground">{{ project.statusLine }}</span>
        <span class="mt-0.5 flex flex-col gap-1 border-t pt-2 caption text-muted-foreground">
          <span>
            Entrega final {{ project.isDelayed ? '(reprogramada)' : 'prevista' }}:
            <strong class="body-xs" :class="project.isDelayed ? 'text-primary' : 'text-foreground'">
              {{ formatDate(project.forecastEndOn) }}
            </strong>
          </span>
          <span
            v-if="project.pauseText"
            class="mt-1 self-start rounded-full border border-foreground px-2 font-bold text-foreground"
          >
            Pausado · {{ project.pauseText }}
          </span>
        </span>
      </span>
    </RouterLink>
    <Button
      v-if="project.action"
      as-child
      :variant="project.action.tone === 'turn' ? 'strip' : 'stripInfo'"
      size="strip"
    >
      <RouterLink :to="`/projetos/${project.id}`">
        <span
          v-if="project.action.seal"
          class="flex size-5 shrink-0 items-center justify-center rounded-full body-xs font-bold text-primary-foreground"
          :class="project.action.seal.tone === 'late' ? 'bg-primary' : 'bg-brand'"
          role="img"
          :aria-label="project.action.seal.label"
          :title="project.action.seal.label"
        >
          !
        </span>
        <span class="flex-1">{{ project.action.text }}</span>
        <b :class="project.action.tone === 'turn' ? 'text-primary' : 'text-muted-foreground'">
          {{ project.action.label }}
        </b>
      </RouterLink>
    </Button>
  </Card>
</template>
