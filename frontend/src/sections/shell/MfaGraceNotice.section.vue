<script setup lang="ts">
import { Button } from '@components/ui/button'
import { TypographyText } from '@components/ui/typography'
import { useMfaGrace } from '@composables/mfa-grace.composable'
import { ShieldAlertIcon } from '@lucide/vue'
import { RouterLink } from 'vue-router'

const { deadline } = useMfaGrace()
</script>

<template>
  <section
    v-if="deadline"
    class="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/8 p-4 sm:flex-row sm:items-center sm:justify-between"
  >
    <div class="flex items-start gap-3">
      <ShieldAlertIcon class="mt-0.5 size-5 shrink-0 text-warning" />
      <div class="flex flex-col gap-0.5">
        <TypographyText class="font-semibold"
          >Ative a verificação em duas etapas até {{ deadline }}</TypographyText
        >
        <TypographyText size="sm" tone="muted">
          Depois disso, o portal só abre quando ela estiver ativa.
        </TypographyText>
      </div>
    </div>
    <Button as-child class="shrink-0">
      <RouterLink :to="{ name: 'mfa-setup' }">Ativar agora</RouterLink>
    </Button>
  </section>
</template>
