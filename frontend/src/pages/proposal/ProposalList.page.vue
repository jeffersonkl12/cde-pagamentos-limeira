<script setup lang="ts">
import ProposalBoard from '@sections/proposal/ProposalBoard.section.vue'

/** Set when the address points at one proposal. */
defineProps<{ proposalId?: string }>()
</script>

<template>
  <ProposalBoard :open-id="proposalId" />
</template>
