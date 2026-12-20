<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { DownloadIcon, FileIcon } from '@lucide/vue'

defineProps<{ title: string; description?: string; files: { name: string; sizeMb: number }[] }>()
const emit = defineEmits<{ download: [name: string] }>()
</script>

<template>
  <Card v-if="files.length > 0">
    <CardHeader>
      <CardTitle>{{ title }}</CardTitle>
      <CardDescription v-if="description">{{ description }}</CardDescription>
    </CardHeader>
    <CardContent>
      <ul class="flex flex-col divide-y">
        <li v-for="file in files" :key="file.name" class="flex items-center gap-3 py-2.5">
          <FileIcon class="size-4 shrink-0 text-muted-foreground" />
          <TypographyText as="span" size="sm" class="min-w-0 flex-1 truncate">{{
            file.name
          }}</TypographyText>
          <TypographyText as="span" size="caption" tone="muted"
            >{{ file.sizeMb }} MB</TypographyText
          >
          <Button size="sm" variant="outline" @click="emit('download', file.name)">
            <DownloadIcon />
            Baixar
          </Button>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
