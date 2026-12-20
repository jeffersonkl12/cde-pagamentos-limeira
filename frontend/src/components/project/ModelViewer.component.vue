<script setup lang="ts">
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { TypographyText } from '@components/ui/typography'
import { MaximizeIcon, MoveIcon, Rotate3dIcon, ZoomInIcon } from '@lucide/vue'
import type { RevisionItem } from '@typings/phase.types'

defineProps<{ item: RevisionItem | null; versionLabel: string }>()
const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{{ item?.name }}</DialogTitle>
        <DialogDescription
          >{{ versionLabel }} · gire, aproxime e confira os detalhes.</DialogDescription
        >
      </DialogHeader>
      <div
        class="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg border bg-muted"
      >
        <svg viewBox="0 0 240 135" class="size-full text-muted-foreground" aria-hidden="true">
          <rect x="0" y="105" width="240" height="30" class="fill-border" />
          <rect
            x="60"
            y="30"
            width="120"
            height="75"
            class="fill-card stroke-current"
            stroke-width="1.5"
          />
          <rect x="60" y="30" width="120" height="14" class="fill-primary/80" />
          <rect
            v-for="column in 4"
            :key="column"
            :x="68 + (column - 1) * 28"
            y="54"
            width="18"
            height="22"
            class="fill-info/30 stroke-current"
            stroke-width="1"
          />
          <rect x="108" y="82" width="24" height="23" class="fill-brand/70" />
        </svg>
        <Badge variant="muted" class="absolute top-3 left-3">{{ item?.art }}</Badge>
        <Badge variant="warning" class="absolute top-3 right-3">Modelo ilustrativo</Badge>
        <div
          class="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1 rounded-lg border bg-background/95 p-1 shadow-sm"
        >
          <Button size="icon" variant="ghost" disabled aria-label="Girar"><Rotate3dIcon /></Button>
          <Button size="icon" variant="ghost" disabled aria-label="Mover"><MoveIcon /></Button>
          <Button size="icon" variant="ghost" disabled aria-label="Aproximar"
            ><ZoomInIcon /></Button
          >
          <Button size="icon" variant="ghost" disabled aria-label="Tela cheia"
            ><MaximizeIcon /></Button
          >
        </div>
      </div>
      <TypographyText size="sm" tone="muted">
        Nesta demonstração o modelo 3D aparece como ilustração. Ao conectar o portal ao visualizador
        de modelos, você poderá girar e comentar direto no desenho.
      </TypographyText>
    </DialogContent>
  </Dialog>
</template>
