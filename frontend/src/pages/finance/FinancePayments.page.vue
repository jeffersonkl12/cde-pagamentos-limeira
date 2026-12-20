<script setup lang="ts">
import PageHeader from '@components/common/PageHeader.component.vue'
import PaymentOverview from '@sections/finance/PaymentOverview.section.vue'
</script>

<template>
  <PageHeader
    title="Pagamentos"
    subtitle="As parcelas do seu contrato, o que já foi pago e o que falta."
  />
  <PaymentOverview />
</template>
