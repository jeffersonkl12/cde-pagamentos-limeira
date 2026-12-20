<script setup lang="ts">
import PageHeader from '@components/common/PageHeader.component.vue'
import { useCurrentUser } from '@composables/current-user.composable'
import { computed } from 'vue'

const { firstName, isTeam, companyLabel } = useCurrentUser()

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
})
</script>

<template>
  <PageHeader
    :title="`${greeting}, ${firstName}`"
    :subtitle="
      isTeam
        ? 'Aqui está o que a equipe precisa fazer hoje.'
        : `Acompanhe os projetos de ${companyLabel}.`
    "
  />
</template>
