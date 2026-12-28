<script setup lang="ts">
import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { PaperclipIcon } from '@lucide/vue'
import type { RequestDetails } from '@typings/proposal-view.types'

defineProps<{ details: RequestDetails | null; canAnswer: boolean }>()
const emit = defineEmits<{ close: []; prepare: [id: string]; outOfScope: [id: string] }>()
</script>

<template>
  <Dialog :open="details !== null" @update:open="emit('close')">
    <DialogContent v-if="details" class="max-h-[90dvh] overflow-y-auto">
      <DialogHeader class="px-6">
        <DialogTitle>{{ details.title }}</DialogTitle>
        <DialogDescription>{{ details.subtitle }}</DialogDescription>
      </DialogHeader>

      <dl class="flex flex-col divide-y">
        <div v-for="row in details.rows" :key="row.label" class="flex flex-col gap-0.5 py-2">
          <dt class="caption text-muted-foreground">{{ row.label }}</dt>
          <dd class="body-sm">{{ row.value }}</dd>
        </div>
      </dl>

      <div v-if="details.files.length > 0" class="flex flex-col items-start gap-1">
        <p class="caption text-muted-foreground">Anexos</p>
        <Button v-for="file in details.files" :key="file.id" as-child variant="link" size="xs">
          <a :href="file.href" target="_blank" rel="noopener" class="max-w-full">
            <PaperclipIcon />
            <span class="truncate">{{ file.name }}</span>
          </a>
        </Button>
      </div>

      <div v-if="details.reply" class="rounded-md border-l-3 border-brand bg-turn px-3 py-2.5">
        <p class="caption font-bold text-muted-foreground">Resposta da Limeira</p>
        <p class="body-sm">“{{ details.reply }}”</p>
      </div>
      <DialogFooter v-else-if="canAnswer" class="gap-2">
        <Button type="button" variant="outline" @click="emit('outOfScope', details.id)">
          Fora do escopo
        </Button>
        <Button type="button" @click="emit('prepare', details.id)">Preparar proposta</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
