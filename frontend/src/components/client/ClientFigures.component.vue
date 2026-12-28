<script setup lang="ts">
import { Avatar, AvatarFallback } from '@components/ui/avatar'
import type { ClientSummary } from '@typings/register.types'
import { getInitials } from '@utils/format.utils'

/** The numbers of an open client card. */
defineProps<{ client: ClientSummary }>()

const term = 'eyebrow text-muted-foreground'
const value = 'mt-0.5 font-bold'
const extra = 'mt-0.5 flex flex-col caption font-normal text-muted-foreground'
</script>

<template>
  <dl class="grid grid-cols-2 gap-x-4 gap-y-2.5 lg:grid-cols-4">
    <div class="col-span-2 min-w-0">
      <dt :class="term">Master do cliente</dt>
      <dd :class="value">
        <template v-if="client.master">
          <span class="flex items-center gap-2">
            <Avatar class="size-6">
              <AvatarFallback class="bg-chip caption font-bold">
                {{ getInitials(client.master.name) }}
              </AvatarFallback>
            </Avatar>
            {{ client.master.name }}
          </span>
          <span :class="[extra, 'wrap-break-word']">{{ client.master.contact }}</span>
        </template>
        <template v-else>—</template>
      </dd>
    </div>
    <div class="col-span-2 sm:col-span-1 lg:col-span-2">
      <dt :class="term">Valor total em projetos</dt>
      <dd :class="value">
        {{ client.totalValue }}
        <span :class="extra">{{ client.contractCount }}</span>
      </dd>
    </div>
    <div>
      <dt :class="term">Entregas pendentes</dt>
      <dd :class="[value, client.deliveries > 0 && 'text-primary']">{{ client.deliveries }}</dd>
    </div>
    <div>
      <dt :class="term">Aguardando o cliente</dt>
      <dd :class="value">{{ client.awaiting }}</dd>
    </div>
    <div>
      <dt :class="term">Pedidos de proposta</dt>
      <dd :class="[value, client.requestCount > 0 && 'text-primary']">
        {{ client.requestCount }}
        <span :class="extra">
          <span v-for="line in client.requestLines" :key="line">{{ line }}</span>
        </span>
      </dd>
    </div>
    <div>
      <dt :class="term">Propostas em aberto</dt>
      <dd :class="value">{{ client.openProposalCount }}</dd>
    </div>
    <div>
      <dt :class="term">Em contratação</dt>
      <dd :class="value">
        {{ client.contractingCount }}
        <span :class="extra">
          <span v-for="line in client.contractingLines" :key="line">{{ line }}</span>
        </span>
      </dd>
    </div>
    <div>
      <dt :class="term">Projetos pausados</dt>
      <dd :class="value">
        {{ client.pausedCount }}
        <span v-if="client.pausedCount > 0" :class="extra">
          {{ client.pausedCount }} por pendência do cliente
        </span>
      </dd>
    </div>
    <div class="col-span-2">
      <dt :class="term">Pendência de pagamento</dt>
      <dd :class="[value, client.pendingPayment && 'text-primary']">
        {{ client.pendingPayment ?? 'Nenhuma' }}
        <span :class="extra">
          <span v-for="line in client.paymentLines" :key="line">{{ line }}</span>
        </span>
      </dd>
    </div>
  </dl>
</template>
