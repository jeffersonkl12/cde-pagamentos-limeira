<script setup lang="ts">
import PageHeader from '@components/common/PageHeader.component.vue'
import { useCurrentUser } from '@composables/current-user.composable'
import PeopleOverview from '@sections/people/PeopleOverview.section.vue'
import { computed } from 'vue'

const { me } = useCurrentUser()
const clientId = computed(() => me.value?.client?.id ?? null)
</script>

<template>
  <PageHeader
    title="Pessoas"
    subtitle="Quem da sua empresa acessa o portal e quais projetos cada pessoa pode abrir."
  />
  <PeopleOverview :client-id="clientId" />
</template>
