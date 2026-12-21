<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText } from '@components/ui/typography'
import { CopyIcon } from '@lucide/vue'
import { useClipboard } from '@vueuse/core'

defineProps<{ codes: string[] }>()

const { copy, copied: isCopied } = useClipboard({ legacy: true })
</script>

<template>
  <div class="flex flex-col gap-3">
    <ul class="grid grid-cols-2 gap-2 rounded-xl border bg-card p-4" aria-label="Códigos">
      <li v-for="code in codes" :key="code" class="text-center">
        <TypographyText as="span" class="font-mono">{{ code }}</TypographyText>
      </li>
    </ul>
    <Button variant="outline" @click="copy(codes.join('\n'))">
      <CopyIcon />
      {{ isCopied ? 'Copiado' : 'Copiar códigos' }}
    </Button>
  </div>
</template>
