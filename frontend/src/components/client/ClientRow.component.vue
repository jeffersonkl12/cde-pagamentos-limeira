<script setup lang="ts">
import ClientFigures from '@components/client/ClientFigures.component.vue'
import ClientProjectCard from '@components/client/ClientProjectCard.component.vue'
import ClientProposalCard from '@components/client/ClientProposalCard.component.vue'
import { Button } from '@components/ui/button'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import type { ClientSummary } from '@typings/register.types'
import { cn } from 'cn'
import { RouterLink } from 'vue-router'

/** A company of the list: the summary line, and everything about it once opened. */
defineProps<{ client: ClientSummary; open: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
</script>

<template>
  <li class="border-b">
    <div
      class="grid items-center gap-x-6 gap-y-2 py-3.5 lg:grid-cols-[minmax(13.75rem,1.1fr)_2fr_auto] lg:px-1 lg:py-4"
    >
      <div class="min-w-0">
        <b class="block body-md">{{ client.tradeName }}</b>
        <span class="caption text-muted-foreground">{{ client.caption }}</span>
      </div>
      <ul
        class="flex flex-wrap gap-x-4.5 gap-y-1 body-xs text-muted-foreground"
        aria-label="Resumo"
      >
        <li
          v-for="indicator in client.indicators"
          :key="indicator.text"
          :class="
            cn(
              indicator.tone === 'strong' && 'font-bold text-foreground',
              indicator.tone === 'alert' && 'font-bold text-primary',
            )
          "
        >
          {{ indicator.text }}
        </li>
      </ul>
      <Button
        type="button"
        variant="outline"
        class="justify-self-start whitespace-nowrap"
        :aria-expanded="open"
        @click="emit('toggle')"
      >
        {{ open ? 'Ver menos' : 'Ver mais' }}
        <span class="sr-only">sobre {{ client.tradeName }}</span>
      </Button>
    </div>

    <div v-if="open" class="flex flex-col gap-5 pb-5 lg:px-1">
      <div class="flex justify-end">
        <Button as-child variant="outline">
          <RouterLink :to="{ name: 'client-edit', params: { clientId: client.id } }">
            Editar cadastro e Master
          </RouterLink>
        </Button>
      </div>
      <ClientFigures :client="client" />

      <section :aria-label="`Projetos de ${client.tradeName}`">
        <div class="mb-2.5 flex flex-wrap items-baseline justify-between gap-3">
          <TypographyTitle as="h3" size="xs">
            Projetos
            <span class="body-sm font-normal text-faint">{{ client.projects.length }}</span>
          </TypographyTitle>
          <Button as-child variant="link" size="xs" class="min-h-8 px-0">
            <RouterLink :to="{ name: 'projects', query: { busca: client.tradeName } }">
              Ver projetos deste cliente
            </RouterLink>
          </Button>
        </div>
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
          <li v-for="project in client.projects" :key="project.id">
            <ClientProjectCard :project="project" />
          </li>
        </ul>
      </section>

      <section :aria-label="`Propostas de ${client.tradeName}`">
        <div class="mb-2.5 flex flex-wrap items-baseline justify-between gap-3">
          <TypographyTitle as="h3" size="xs">
            Pedidos e propostas
            <span class="body-sm font-normal text-faint">{{ client.proposals.length }}</span>
          </TypographyTitle>
          <Button
            v-if="client.openItemCount > 0"
            as-child
            variant="link"
            size="xs"
            class="min-h-8 px-0"
          >
            <RouterLink :to="{ name: 'proposals', query: { busca: client.tradeName } }">
              Ver em aberto ({{ client.openItemCount }})
            </RouterLink>
          </Button>
        </div>
        <ul
          v-if="client.proposals.length > 0"
          class="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3"
        >
          <li v-for="item in client.proposals" :key="item.id">
            <ClientProposalCard :item="item" />
          </li>
        </ul>
        <TypographyText v-else size="sm" tone="muted">Nenhuma proposta.</TypographyText>
      </section>
    </div>
  </li>
</template>
