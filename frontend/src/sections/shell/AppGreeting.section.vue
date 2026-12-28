<script setup lang="ts">
import { TypographySubtitle, TypographyTitle } from '@components/ui/typography'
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
  <div class="mb-2 flex flex-col gap-1.5">
    <TypographyTitle as="h1" size="lg">{{ greeting }}, {{ firstName }}.</TypographyTitle>
    <TypographySubtitle>
      {{
        isTeam
          ? 'Aqui está o que a equipe precisa fazer hoje.'
          : `Acompanhe os projetos de ${companyLabel}.`
      }}
    </TypographySubtitle>
  </div>
</template>
