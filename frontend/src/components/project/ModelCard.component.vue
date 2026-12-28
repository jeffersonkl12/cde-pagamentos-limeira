<script setup lang="ts">
import ModelViewerCard from '@components/reader/ModelViewerCard.component.vue'
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { DownloadIcon, UploadIcon } from '@lucide/vue'
import type { ModelView } from '@typings/project-view.types'

defineProps<{ model: ModelView; isPhone: boolean; isDrawing: boolean }>()
const emit = defineEmits<{
  select: [code: string]
  /** Sends IFC files, of one discipline when it is named. */
  upload: [discipline: string | null]
  publish: []
  open: []
  openWindow: []
  showNotes: []
}>()
</script>

<template>
  <section class="flex flex-col gap-3">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <TypographyTitle as="h3" size="sm">Modelo</TypographyTitle>
      <span class="caption text-muted-foreground">{{ model.title }} · {{ model.code }}</span>
    </div>
    <template v-if="model.revisions.length">
      <fieldset class="flex flex-wrap gap-2" aria-label="Revisões do modelo">
        <Button
          v-for="revision in model.revisions"
          :key="revision.code"
          variant="chip"
          size="chip"
          :class="revision.isArchived && 'border-dashed'"
          :aria-pressed="revision.code === model.selected"
          @click="emit('select', revision.code)"
        >
          <span
            v-if="revision.isPublished && !revision.isArchived"
            class="size-2 rounded-full bg-success"
          />
          {{ revision.code }} {{ revision.stateText }}
        </Button>
      </fieldset>
      <TypographyText size="sm" tone="muted">{{ model.info }}</TypographyText>
      <ModelViewerCard
        v-if="model.viewer"
        :viewer="model.viewer"
        :is-phone="isPhone"
        :is-drawing="isDrawing"
        @open="emit('open')"
        @open-window="emit('openWindow')"
        @show-notes="emit('showNotes')"
      />
      <div class="flex flex-wrap gap-2">
        <Button v-for="file in model.downloads" :key="file.href" as-child variant="outline">
          <a :href="file.href" download><DownloadIcon />{{ file.label }}</a>
        </Button>
      </div>
      <TypographyText v-if="model.downloads.length" size="caption" tone="muted"
        >O arquivo baixado leva a revisão no nome.</TypographyText
      >
    </template>
    <TypographyText v-else size="sm" tone="muted">{{ model.emptyText }}</TypographyText>
    <template v-if="model.publishing">
      <div class="flex flex-wrap items-center gap-3">
        <Button
          v-if="model.publishing.mode === 'share'"
          variant="outline"
          :disabled="!!model.publishing.blockedReason"
          @click="emit('upload', null)"
        >
          <UploadIcon />Subir IFC
        </Button>
        <Button
          v-else-if="model.publishing.mode !== 'closed'"
          :disabled="!!model.publishing.blockedReason"
          @click="emit('publish')"
        >
          {{
            model.publishing.mode === 'publish'
              ? `Publicar a ${model.publishing.nextCode}`
              : 'Publicar o Estudo preliminar'
          }}
        </Button>
        <TypographyText size="caption" tone="muted" class="flex-1 basis-60">
          {{ model.publishing.blockedReason || model.publishing.hint }}
        </TypographyText>
      </div>
      <details v-if="model.publishing.mode === 'share'">
        <summary class="cursor-pointer body-sm font-bold">
          Disciplinas que formam o modelo ({{ model.publishing.disciplines.length }})
        </summary>
        <ul class="mt-2 flex flex-col divide-y divide-border">
          <li
            v-for="discipline in model.publishing.disciplines"
            :key="discipline.key"
            class="flex items-center justify-between gap-2 py-2"
          >
            <span class="body-sm">{{ discipline.name }}</span>
            <Button
              variant="ghost"
              size="sm"
              :disabled="!!model.publishing.blockedReason"
              :aria-label="`Subir o IFC de ${discipline.name}`"
              @click="emit('upload', discipline.key)"
            >
              <UploadIcon />Subir IFC
            </Button>
          </li>
        </ul>
      </details>
    </template>
  </section>
</template>
