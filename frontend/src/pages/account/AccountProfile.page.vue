<script setup lang="ts">
import PageHeader from '@components/common/PageHeader.component.vue'
import ProfileForm from '@sections/account/ProfileForm.section.vue'
import SecuritySettings from '@sections/account/SecuritySettings.section.vue'
</script>

<template>
  <PageHeader
    title="Meu perfil"
    subtitle="Seus dados e como a Limeira entra em contato com você."
  />
  <ProfileForm />
  <SecuritySettings />
</template>
