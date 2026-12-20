<script setup lang="ts">
import PageHeader from '@components/common/PageHeader.component.vue'
import PeopleOverview from '@sections/people/PeopleOverview.section.vue'
</script>

<template>
  <PageHeader title="Equipe Limeira" subtitle="Quem da Limeira acessa o portal." />
  <PeopleOverview :client-id="null" />
</template>
