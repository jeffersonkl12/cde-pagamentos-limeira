<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyTitle } from '@components/ui/typography'

/** The confirmation, with what happens next. */
defineProps<{ name: string; sentOn: string; sentBy: string; dueOn: string }>()
const emit = defineEmits<{ leave: [] }>()
</script>

<template>
  <div
    role="status"
    class="mx-auto flex w-full max-w-180 flex-col items-center rounded-sm border bg-card px-4.5 py-7 text-center sm:px-8 sm:py-10"
  >
    <span
      class="flex size-16 items-center justify-center rounded-full bg-brand text-brand-foreground"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        class="size-8.5"
      >
        <path d="M8 17l5 5 11-12" />
      </svg>
    </span>
    <TypographyTitle as="h1" size="md" class="mt-3.5 mb-2">Pedido enviado</TypographyTitle>
    <p class="mb-5.5 max-w-130 text-muted-foreground">
      {{ name }} já está com a Limeira. A proposta chega aqui, na aba Propostas, até
      <b>{{ dueOn }}</b>, e o aviso vem pelo sininho.
    </p>
    <ol class="mb-6.5 w-full max-w-110 text-left">
      <li class="relative flex flex-col pb-4.5 pl-7.5">
        <span
          aria-hidden="true"
          class="absolute top-1.5 left-1.5 size-2.5 rounded-full border-2 border-brand bg-brand"
        />
        <span aria-hidden="true" class="absolute top-5 bottom-0 left-2.75 border-l-2" />
        <b>Pedido recebido</b>
        <span class="body-xs text-muted-foreground">{{ sentOn }} · {{ sentBy }}</span>
      </li>
      <li class="relative flex flex-col pb-4.5 pl-7.5">
        <span
          aria-hidden="true"
          class="absolute top-1.5 left-1.5 size-2.5 rounded-full border-2 bg-card"
        />
        <span aria-hidden="true" class="absolute top-5 bottom-0 left-2.75 border-l-2" />
        <b>A Limeira prepara a proposta</b>
        <span class="body-xs text-muted-foreground"
          >escopo, planos, prazo e preço — até {{ dueOn }}</span
        >
      </li>
      <li class="relative flex flex-col pl-7.5">
        <span
          aria-hidden="true"
          class="absolute top-1.5 left-1.5 size-2.5 rounded-full border-2 bg-card"
        />
        <b>Você confere e aprova aqui</b>
        <span class="body-xs text-muted-foreground"
          >a proposta interativa abre no portal, com os planos lado a lado</span
        >
      </li>
    </ol>
    <Button type="button" @click="emit('leave')">Voltar às propostas</Button>
  </div>
</template>
