<script setup lang="ts">
import PageHeader from '@components/common/PageHeader.component.vue'
import ClientRegister from '@sections/client/ClientRegister.section.vue'
</script>

<template>
  <PageHeader
    title="Cadastrar cliente"
    subtitle="Depois de cadastrar, convide as pessoas da empresa."
    back-to="/clientes"
    back-label="Todos os clientes"
  />
  <ClientRegister />
</template>
