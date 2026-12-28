<script setup lang="ts">
import AppFooter from '@sections/shell/AppFooter.section.vue'
import AppGreeting from '@sections/shell/AppGreeting.section.vue'
import AppNavigation from '@sections/shell/AppNavigation.section.vue'
import AppTopbar from '@sections/shell/AppTopbar.section.vue'
import MfaGraceNotice from '@sections/shell/MfaGraceNotice.section.vue'
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'

const route = useRoute()
const isBoard = computed(() => route.meta.board === true)
</script>

<template>
  <div class="flex min-h-svh flex-col">
    <AppTopbar :is-wide="isBoard" />
    <main
      class="mx-auto flex w-full flex-1 flex-col gap-5 px-4 pt-7 pb-12 sm:pt-10 sm:pb-16"
      :class="isBoard ? 'max-w-320' : 'max-w-260'"
    >
      <template v-if="isBoard">
        <AppGreeting />
        <AppNavigation />
      </template>
      <MfaGraceNotice />
      <RouterView />
    </main>
    <AppFooter />
  </div>
</template>
