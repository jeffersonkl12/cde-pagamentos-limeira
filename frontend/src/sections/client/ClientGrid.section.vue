<script setup lang="ts">
import ClientCard from '@components/client/ClientCard.component.vue'
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import { Button } from '@components/ui/button'
import { Input } from '@components/ui/input'
import { useClientList } from '@composables/client-list.composable'
import { usePermissions } from '@composables/permissions.composable'
import { PlusIcon, SearchIcon } from '@lucide/vue'
import { RouterLink } from 'vue-router'

const { visible, total, query, isFirstLoad, errorMessage, reload } = useClientList()
const { canManageClients } = usePermissions()
</script>

<template>
  <section class="flex flex-col gap-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="relative w-full sm:max-w-xs">
        <SearchIcon
          class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          v-model="query"
          class="pl-9"
          placeholder="Buscar por nome, CNPJ ou cidade"
          aria-label="Buscar clientes"
        />
      </div>
      <Button v-if="canManageClients" as-child>
        <RouterLink to="/clientes/novo"><PlusIcon />Cadastrar cliente</RouterLink>
      </Button>
    </div>
    <AsyncBlock
      :is-loading="isFirstLoad"
      :error="errorMessage"
      :is-empty="visible.length === 0"
      :empty-title="total === 0 ? 'Nenhum cliente ainda' : 'Nenhum cliente encontrado'"
      :empty-text="
        total === 0 ? 'Cadastre o primeiro cliente para começar.' : 'Tente outro nome ou CNPJ.'
      "
      @retry="reload"
    >
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ClientCard v-for="client in visible" :key="client.id" :client="client" />
      </div>
    </AsyncBlock>
  </section>
</template>
