<script setup lang="ts">
import ProposalDetail from '@sections/proposal/ProposalDetail.section.vue'

defineProps<{ proposalId: string }>()
</script>

<template>
  <ProposalDetail :proposal-id="proposalId" />
</template>
