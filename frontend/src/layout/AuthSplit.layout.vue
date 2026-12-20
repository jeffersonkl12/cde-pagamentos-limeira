<script setup lang="ts">
import logoUrl from '@assets/limeira-logo.png'
import { TypographySubtitle, TypographyText, TypographyTitle } from '@components/ui/typography'
import { CheckIcon } from '@lucide/vue'

const highlights = [
  'Veja em que etapa está o seu projeto, sem precisar perguntar',
  'Aprove cada etapa com segurança, no seu tempo',
  'Converse com a equipe da Limeira direto no projeto',
]
</script>

<template>
  <div class="grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
    <aside
      class="flex flex-col justify-between gap-10 bg-brand-gradient p-6 text-primary-foreground sm:p-10"
    >
      <img :src="logoUrl" alt="Limeira Engenharia" class="h-10 w-auto self-start">
      <div class="flex max-w-md flex-col gap-6">
        <TypographyTitle as="h2" size="xl" class="text-primary-foreground">
          Seu projeto, do primeiro esboço à entrega final.
        </TypographyTitle>
        <ul class="flex flex-col gap-3">
          <li v-for="highlight in highlights" :key="highlight" class="flex items-start gap-3">
            <span
              class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-foreground/20"
            >
              <CheckIcon class="size-3" />
            </span>
            <TypographyText class="text-primary-foreground">{{ highlight }}</TypographyText>
          </li>
        </ul>
      </div>
      <TypographyText size="caption" class="hidden text-primary-foreground/80 lg:block">
        CDE · Ambiente comum de dados da Limeira Engenharia
      </TypographyText>
    </aside>
    <main class="flex items-center justify-center bg-background p-6 sm:p-10">
      <div class="flex w-full max-w-md flex-col gap-6">
        <slot />
        <TypographySubtitle size="sm" class="text-center"
          >Limeira Engenharia · Rio de Janeiro</TypographySubtitle
        >
      </div>
    </main>
  </div>
</template>
