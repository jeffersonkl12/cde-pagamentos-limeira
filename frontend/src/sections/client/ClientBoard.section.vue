<script setup lang="ts">
import ClientRow from '@components/client/ClientRow.component.vue'
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ListFilters from '@components/common/ListFilters.component.vue'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { useClientList } from '@composables/client-list.composable'
import { RouterLink } from 'vue-router'

const {
  clients,
  visible,
  query,
  filters,
  resultText,
  openIds,
  toggle,
  clear,
  toggleOpen,
  isFirstLoad,
  errorMessage,
  reload,
} = useClientList()
</script>

<template>
  <Card>
    <CardContent class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <TypographyTitle size="sm">
          Clientes
          <span class="ml-1 body-sm font-normal text-faint">{{ clients.length || '' }}</span>
        </TypographyTitle>
        <Button as-child size="sm">
          <RouterLink :to="{ name: 'client-new' }">Adicionar cliente</RouterLink>
        </Button>
      </div>

      <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" @retry="reload">
        <ListFilters
          v-model:query="query"
          label="Buscar clientes"
          placeholder="Buscar empresa, CNPJ, contato ou obra"
          :options="filters"
          :result-text="resultText"
          @toggle="toggle"
          @clear="clear"
        />
        <TypographyText v-if="visible.length === 0" tone="muted" class="py-8 text-center">
          {{
            clients.length === 0
              ? 'Nenhum cliente cadastrado.'
              : 'Nenhum cliente encontrado com essa busca e esses filtros.'
          }}
        </TypographyText>
        <ul v-else class="border-t">
          <ClientRow
            v-for="client in visible"
            :key="client.id"
            :client="client"
            :open="openIds.includes(client.id)"
            @toggle="toggleOpen(client.id)"
          />
        </ul>
      </AsyncBlock>
    </CardContent>
  </Card>
</template>
