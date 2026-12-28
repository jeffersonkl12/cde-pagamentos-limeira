<script setup lang="ts">
import logoUrl from '@assets/limeira-logo.png'
import { useCurrentUser } from '@composables/current-user.composable'
import NoticeBell from '@sections/shell/NoticeBell.section.vue'
import UserMenu from '@sections/shell/UserMenu.section.vue'
import { RouterLink } from 'vue-router'

defineProps<{ isWide: boolean }>()

const { isTeam, companyLabel } = useCurrentUser()
</script>

<template>
  <header
    class="text-primary-foreground"
    :class="
      isTeam
        ? 'border-b-4 border-brand bg-foreground'
        : 'border-b border-primary-foreground/18 bg-brand-gradient'
    "
  >
    <div
      class="mx-auto flex w-full items-center justify-between gap-4 px-4"
      :class="isWide ? 'max-w-320' : 'max-w-260'"
    >
      <div class="flex min-w-0 items-center gap-2 sm:gap-3.5">
        <RouterLink to="/" class="-ml-3.5 p-3.5" aria-label="Limeira Engenharia — início">
          <img :src="logoUrl" alt="Limeira Engenharia" class="h-10 w-auto sm:h-11">
        </RouterLink>
        <span v-if="isTeam" class="rounded-md border border-brand px-2 py-1 eyebrow">
          Equipe<span class="hidden sm:inline"> Limeira</span>
        </span>
      </div>
      <div class="flex items-center gap-4">
        <span v-if="!isTeam" class="hidden truncate body-sm text-primary-foreground/85 sm:block">
          {{ companyLabel }}
        </span>
        <NoticeBell />
        <UserMenu />
      </div>
    </div>
  </header>
</template>
