<script setup lang="ts">
const year = new Date().getFullYear()
</script>

<template>
  <footer
    class="border-t border-primary-foreground/18 bg-foreground px-4 py-7 text-center body-sm text-primary-foreground/60"
  >
    © {{ year }} Limeira Engenharia
  </footer>
</template>
