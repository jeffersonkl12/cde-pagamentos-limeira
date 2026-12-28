<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { DownloadIcon, UploadIcon } from '@lucide/vue'
import type { DocumentBlock, DocumentLine } from '@typings/project-view.types'

defineProps<{ block: DocumentBlock }>()
const emit = defineEmits<{
  send: []
  resend: [line: DocumentLine]
  accept: [line: DocumentLine]
  refuse: [line: DocumentLine]
  upload: [line: DocumentLine]
}>()
</script>

<template>
  <section class="flex flex-col gap-2">
    <div
      v-if="block.title || block.canSend"
      class="flex flex-wrap items-center justify-between gap-2"
    >
      <TypographyTitle as="h3" size="sm">{{ block.title }}</TypographyTitle>
      <Button v-if="block.canSend" variant="outline" size="sm" @click="emit('send')">
        <UploadIcon />Enviar arquivo
      </Button>
    </div>
    <ul v-if="block.lines.length" class="flex flex-col divide-y divide-border">
      <li v-for="line in block.lines" :key="line.code" class="flex flex-col gap-2 py-3">
        <div class="flex flex-wrap items-start gap-3">
          <div class="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
            <span class="body-sm font-bold">{{ line.name }}</span>
            <span class="caption break-all text-muted-foreground">{{ line.fullCode }}</span>
            <span class="caption text-muted-foreground">{{ line.meta }}</span>
            <span v-if="line.status" class="caption font-bold">{{ line.status }}</span>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button
              v-for="file in line.files"
              :key="file.href"
              as-child
              variant="outline"
              size="sm"
            >
              <a
                :href="file.href"
                download
                :aria-label="`Baixar ${file.label}`"
                :title="file.label"
              >
                <DownloadIcon />Baixar
              </a>
            </Button>
            <Button v-if="line.canResend" size="sm" @click="emit('resend', line)">
              <UploadIcon />Enviar nova versão
            </Button>
            <Button
              v-if="line.uploadLabel"
              size="sm"
              :aria-label="`${line.uploadLabel}: ${line.name}`"
              @click="emit('upload', line)"
            >
              <UploadIcon />{{ line.uploadLabel }}
            </Button>
            <template v-if="line.canConfer">
              <Button variant="outline" size="sm" @click="emit('refuse', line)">
                Pedir nova versão
              </Button>
              <Button size="sm" @click="emit('accept', line)">Aprovar</Button>
            </template>
          </div>
        </div>
        <details v-if="line.history.length" class="caption text-muted-foreground">
          <summary class="cursor-pointer">Revisões anteriores ({{ line.history.length }})</summary>
          <ul class="mt-1 flex flex-col gap-1">
            <li v-for="old in line.history" :key="old.label" class="flex flex-wrap gap-2">
              <span>{{ old.label }}</span>
              <a
                v-for="file in old.files"
                :key="file.href"
                :href="file.href"
                download
                class="break-all underline underline-offset-4"
                >{{
                  file.label
                }}</a
              >
            </li>
          </ul>
        </details>
      </li>
    </ul>
    <TypographyText v-else size="sm" tone="muted">{{ block.emptyText }}</TypographyText>
  </section>
</template>
