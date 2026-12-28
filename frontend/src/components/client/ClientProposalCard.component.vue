<script setup lang="ts">
import { Button } from '@components/ui/button'
import type { ClientProposalItem } from '@typings/register.types'
import { cn } from 'cn'
import { RouterLink } from 'vue-router'

/** A request or a proposal inside a client's card. */
defineProps<{ item: ClientProposalItem }>()
</script>

<template>
  <div
    :class="
      cn(
        'flex h-full flex-col gap-1 rounded-md border p-3 caption text-muted-foreground',
        item.isOpen && 'border-l-3 border-l-brand',
      )
    "
  >
    <span class="chip-text text-foreground">{{ item.status }}</span>
    <b class="body-sm text-foreground">{{ item.title }}</b>
    <span>{{ item.detail }}</span>
    <span v-if="item.price">
      {{ item.price.label }}
      <strong class="text-foreground">{{ item.price.plan }}</strong>
      · <strong class="text-foreground">{{ item.price.total }}</strong>
    </span>
    <Button as-child variant="link" size="xs" class="mt-1 min-h-8 self-start px-0">
      <RouterLink
        :to="
          item.kind === 'request'
            ? { name: 'proposals', query: { pedido: item.id } }
            : { name: 'proposal', params: { proposalId: item.id } }
        "
      >
        {{ item.kind === 'request' ? 'Ver pedido' : 'Ver proposta' }}
      </RouterLink>
    </Button>
  </div>
</template>
