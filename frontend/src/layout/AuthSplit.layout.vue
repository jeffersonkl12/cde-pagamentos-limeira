<script setup lang="ts">
import logoUrl from '@assets/limeira-logo.png'
import watermarkUrl from '@assets/limeira-symbol-watermark.svg'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
</script>

<template>
  <div class="grid min-h-svh sm:grid-cols-2">
    <aside
      class="relative flex flex-col justify-between gap-10 overflow-hidden bg-brand-gradient p-6 sm:p-12"
    >
      <img
        :src="watermarkUrl"
        alt=""
        class="pointer-events-none absolute top-1/2 -right-[18%] w-55 -translate-y-1/2 opacity-20 md:-right-[12%] md:w-[min(78%,35rem)]"
      >
      <img :src="logoUrl" alt="Limeira Engenharia" class="relative h-10 w-auto self-start sm:h-11">
      <div class="relative flex max-w-105 flex-col gap-4">
        <TypographyTitle as="h2" size="xl" class="text-wrap">
          Seu projeto, <em class="text-foreground not-italic">com clareza</em>, em cada etapa.
        </TypographyTitle>
        <TypographyText class="max-w-100 text-primary-foreground/88">
          Propostas, prazos e entregas em um só lugar.
        </TypographyText>
      </div>
      <TypographyText size="sm" class="relative hidden text-primary-foreground/75 sm:block">
        Projetos mais inteligentes, para construções mais eficientes
      </TypographyText>
    </aside>
    <main class="flex items-center justify-center bg-card px-6 py-12">
      <div class="flex w-full max-w-90 flex-col gap-6">
        <slot />
      </div>
    </main>
  </div>
</template>
