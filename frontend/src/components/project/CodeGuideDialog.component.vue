<script setup lang="ts">
import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@components/ui/dialog'
import { TypographyText } from '@components/ui/typography'
import { CODE_FIELDS, CODE_STATES } from '@constants/stage.constants'

defineProps<{ projectId: string }>()
</script>

<template>
  <Dialog>
    <DialogTrigger as-child>
      <Button variant="link" size="sm">Como ler os códigos</Button>
    </DialogTrigger>
    <DialogContent class="max-h-[85svh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Como ler os códigos</DialogTitle>
        <DialogDescription>
          Os arquivos seguem a ISO 19650. Exemplo: {{ projectId }}-LIM-T1-02-DR-EST-0103.
        </DialogDescription>
      </DialogHeader>
      <dl class="flex flex-col divide-y divide-border">
        <div class="flex flex-wrap gap-x-3 py-2">
          <dt class="w-36 body-sm font-bold">Projeto ({{ projectId }})</dt>
          <dd class="flex-1 basis-48 body-sm">o número do seu projeto</dd>
        </div>
        <div v-for="item in CODE_FIELDS" :key="item.field" class="flex flex-wrap gap-x-3 py-2">
          <dt class="w-36 body-sm font-bold">{{ item.field }} ({{ item.example }})</dt>
          <dd class="flex-1 basis-48 body-sm">{{ item.meaning }}</dd>
        </div>
      </dl>
      <dl class="flex flex-col gap-2">
        <div v-for="state in CODE_STATES" :key="state.name">
          <dt class="body-sm font-bold">{{ state.name }}</dt>
          <dd class="body-sm text-muted-foreground">{{ state.meaning }}</dd>
        </div>
      </dl>
      <TypographyText size="sm" tone="muted"
        >Ao baixar, o arquivo leva a revisão no nome.</TypographyText
      >
    </DialogContent>
  </Dialog>
</template>
