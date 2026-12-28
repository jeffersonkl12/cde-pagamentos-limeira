<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { BoxIcon, ExternalLinkIcon } from '@lucide/vue'
import type { ModelViewer } from '@typings/project-view.types'

defineProps<{
  viewer: ModelViewer
  /** Phones get the picture and the notes, not the 3D model. */
  isPhone: boolean
  /** The picture is being drawn right now. */
  isDrawing: boolean
}>()
const emit = defineEmits<{ open: []; openWindow: []; showNotes: [] }>()
</script>

<template>
  <div
    class="grid items-center gap-4 rounded-sm border border-border p-3 md:grid-cols-[14.5rem_1fr]"
  >
    <div class="relative aspect-video w-full overflow-hidden rounded-sm bg-foreground text-card">
      <img
        v-if="viewer.thumbnail"
        :src="viewer.thumbnail"
        alt=""
        class="absolute inset-0 size-full object-cover"
      >
      <span v-else class="absolute inset-0 grid place-items-center caption text-card/70">
        <span v-if="isDrawing">Preparando a imagem do modelo…</span>
        <BoxIcon v-else class="size-11" />
      </span>
      <template v-if="!isPhone">
        <!-- The whole picture opens the model. -->
        <Button
          variant="ghost"
          class="absolute inset-0 size-full rounded-sm border-0 hover:bg-foreground/15"
          :aria-label="`Abrir o modelo 3D — ${viewer.title}`"
          @click="emit('open')"
        />
        <span
          class="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-md bg-foreground/90 px-2.5 py-1 body-xs font-bold"
        >
          <BoxIcon class="size-4" />Abrir o modelo 3D
        </span>
      </template>
    </div>
    <div class="flex min-w-0 flex-col gap-1">
      <span class="eyebrow text-primary">Modelo 3D do empreendimento</span>
      <TypographyTitle as="h4" size="sm">{{ viewer.title }}</TypographyTitle>
      <TypographyText size="sm" tone="muted">{{ viewer.disciplines }}</TypographyText>
      <TypographyText v-if="isPhone" size="sm" tone="muted">
        O modelo 3D abre no computador ou no tablet: no celular, a tela é pequena demais para
        navegar no modelo, ver as propriedades dos elementos e fazer notas. As notas desta etapa
        estão logo abaixo.
      </TypographyText>
      <template v-else>
        <div class="mt-2 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" @click="emit('open')">
            <BoxIcon />Abrir o modelo 3D
          </Button>
          <Button variant="outline" size="sm" @click="emit('openWindow')">
            <ExternalLinkIcon />Em janela própria
          </Button>
        </div>
        <TypographyText size="caption" tone="muted">
          Propriedades, cortes e as notas da etapa ficam no modelo.
        </TypographyText>
      </template>
      <div
        class="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2"
      >
        <span class="body-sm">
          <b>Notas</b>
          {{ viewer.noteCount }} nesta etapa
          <b v-if="viewer.yourTurnCount" class="text-primary">
            · {{ viewer.yourTurnCount }}
            {{ viewer.yourTurnCount === 1 ? 'aguarda' : 'aguardam' }} você
          </b>
        </span>
        <Button
          v-if="!isPhone"
          :variant="viewer.yourTurnCount ? 'default' : 'outline'"
          size="sm"
          @click="emit('showNotes')"
        >
          Ver notas
        </Button>
      </div>
    </div>
  </div>
</template>
