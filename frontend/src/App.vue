<script setup lang="ts">
import { lenisOptions } from '@boot/lenis.boot'
import HomeStart from '@pages/home/HomeStart.page.vue'
import { VueLenis } from 'lenis/vue'
</script>

<template>
  <VueLenis root :options="lenisOptions" />
  <HomeStart />
</template>
