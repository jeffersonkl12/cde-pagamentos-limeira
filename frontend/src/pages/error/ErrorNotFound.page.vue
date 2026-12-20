<script setup lang="ts">
import { Button } from '@components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@components/ui/empty'
import { RouterLink } from 'vue-router'
</script>

<template>
  <main class="flex min-h-svh items-center justify-center bg-background p-6">
    <Empty>
      <EmptyHeader>
        <EmptyTitle>Página não encontrada</EmptyTitle>
        <EmptyDescription>O endereço que você abriu não existe ou foi movido.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button as-child><RouterLink to="/">Voltar ao início</RouterLink></Button>
      </EmptyContent>
    </Empty>
  </main>
</template>
