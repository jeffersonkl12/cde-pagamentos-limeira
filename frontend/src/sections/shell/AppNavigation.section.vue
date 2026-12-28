<script setup lang="ts">
import { Button } from '@components/ui/button'
import { useNavigation } from '@composables/navigation.composable'
import { RouterLink } from 'vue-router'

const { items } = useNavigation()
</script>

<template>
  <nav
    class="flex items-center justify-between gap-1.5 border-b sm:gap-3"
    aria-label="Navegação da Área do Cliente"
  >
    <div
      class="flex min-w-0 flex-1 no-scrollbar items-center justify-between overflow-x-auto sm:flex-wrap sm:justify-start sm:gap-1 sm:overflow-visible"
    >
      <Button v-for="item in items" :key="item.to" as-child variant="nav" size="nav">
        <RouterLink :to="item.to">
          <template v-if="item.shortLabel">
            <span class="sm:hidden">{{ item.shortLabel }}</span>
            <span class="hidden sm:inline">{{ item.label }}</span>
          </template>
          <template v-else>{{ item.label }}</template>
        </RouterLink>
      </Button>
    </div>
    <Button
      as-child
      variant="nav"
      size="nav"
      class="shrink-0 border-l border-l-border font-normal sm:border-l-0"
    >
      <RouterLink to="/">Início</RouterLink>
    </Button>
  </nav>
</template>
