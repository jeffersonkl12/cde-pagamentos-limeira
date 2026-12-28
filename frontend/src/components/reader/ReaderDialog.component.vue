<script setup lang="ts">
import ReaderFrame from '@components/reader/ReaderFrame.component.vue'
import { Button } from '@components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@components/ui/dialog'
import { ExternalLinkIcon, XIcon } from '@lucide/vue'

defineProps<{ open: boolean; title: string; subtitle: string }>()
const emit = defineEmits<{ close: []; detach: []; frame: [target: Window | null] }>()
</script>

<template>
  <Dialog :open="open" @update:open="emit('close')">
    <DialogContent
      :show-close-button="false"
      class="top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-none"
    >
      <header
        class="flex flex-wrap items-center gap-3 bg-primary px-4 py-2 text-primary-foreground"
      >
        <div class="flex min-w-0 flex-1 flex-col">
          <DialogTitle class="truncate body-sm font-bold">{{ title }}</DialogTitle>
          <DialogDescription class="truncate caption text-primary-foreground/80">
            {{ subtitle }}
          </DialogDescription>
        </div>
        <Button
          variant="inverse"
          title="O leitor numa janela separada: dá para levá-lo a outro monitor e continuar usando o portal"
          @click="emit('detach')"
        >
          <ExternalLinkIcon />
          <span class="sr-only sm:not-sr-only">Abrir em janela própria</span>
        </Button>
        <Button
          variant="inverse"
          size="icon"
          aria-label="Fechar o leitor IFC"
          @click="emit('close')"
        >
          <XIcon />
        </Button>
      </header>
      <ReaderFrame title="Leitor IFC" class="w-full flex-1" @frame="emit('frame', $event)" />
    </DialogContent>
  </Dialog>
</template>
