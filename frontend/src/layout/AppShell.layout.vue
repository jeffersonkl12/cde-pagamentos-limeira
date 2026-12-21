<script setup lang="ts">
import { Separator } from '@components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@components/ui/sidebar'
import { TypographyText } from '@components/ui/typography'
import { useCurrentUser } from '@composables/current-user.composable'
import { useTeamTheme } from '@composables/team-theme.composable'
import AppSidebar from '@sections/shell/AppSidebar.section.vue'
import MfaGraceNotice from '@sections/shell/MfaGraceNotice.section.vue'
import NoticeBell from '@sections/shell/NoticeBell.section.vue'
import UserMenu from '@sections/shell/UserMenu.section.vue'
import { RouterView, useRoute } from 'vue-router'

const route = useRoute()
const { isTeam } = useCurrentUser()
useTeamTheme(isTeam)
</script>

<template>
  <SidebarProvider>
    <AppSidebar />
    <SidebarInset class="min-w-0">
      <header
        class="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur"
      >
        <SidebarTrigger class="-ml-1" />
        <Separator orientation="vertical" class="mr-1 h-5" />
        <TypographyText as="span" size="sm" tone="muted">{{ route.meta.title }}</TypographyText>
        <div class="ml-auto flex items-center gap-1">
          <NoticeBell />
          <UserMenu />
        </div>
      </header>
      <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
        <MfaGraceNotice />
        <RouterView />
      </main>
    </SidebarInset>
  </SidebarProvider>
</template>
