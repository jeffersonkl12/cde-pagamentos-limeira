<script setup lang="ts">
import { lenisOptions } from '@boot/lenis.boot'
import { Toaster } from '@components/ui/sonner'
import { VueLenis } from 'lenis/vue'
import { RouterView } from 'vue-router'
import 'vue-sonner/style.css'
</script>

<template>
  <VueLenis root :options="lenisOptions" />
  <RouterView />
  <Toaster position="bottom-center" :duration="4000" />
</template>
