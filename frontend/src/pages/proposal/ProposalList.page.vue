<script setup lang="ts">
import ProposalBoard from '@sections/proposal/ProposalBoard.section.vue'

/** Set when the address points at one proposal or at one request. */
defineProps<{ proposalId?: string; requestId?: string }>()
</script>

<template>
  <ProposalBoard :open-id="proposalId" :open-request-id="requestId" />
</template>
