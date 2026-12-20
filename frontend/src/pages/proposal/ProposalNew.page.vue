<script setup lang="ts">
import PageHeader from '@components/common/PageHeader.component.vue'
import ProposalWizard from '@sections/proposal/ProposalWizard.section.vue'
</script>

<template>
  <PageHeader
    title="Pedir nova proposta"
    subtitle="Responda em poucos passos. A Limeira volta com uma proposta sob medida."
    back-to="/propostas"
    back-label="Todas as propostas"
  />
  <ProposalWizard />
</template>
