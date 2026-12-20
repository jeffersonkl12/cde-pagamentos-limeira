<script setup lang="ts">
import symbolUrl from '@assets/limeira-symbol.png'
import { Badge } from '@components/ui/badge'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@components/ui/sidebar'
import { TypographyText } from '@components/ui/typography'
import { useCurrentUser } from '@composables/current-user.composable'
import { useNavigation } from '@composables/navigation.composable'
import { RouterLink, useRoute } from 'vue-router'

const route = useRoute()
const { items } = useNavigation()
const { isTeam, companyLabel } = useCurrentUser()
const { isMobile, setOpenMobile } = useSidebar()

function isActive(path: string, matches: string[]): boolean {
  if (path === '/') return route.path === '/'
  return matches.some((prefix) => route.path.startsWith(prefix))
}

function closeOnMobile(): void {
  if (isMobile.value) setOpenMobile(false)
}
</script>

<template>
  <Sidebar collapsible="icon">
    <SidebarHeader>
      <div class="flex items-center gap-3 px-1 py-1">
        <img :src="symbolUrl" alt="" class="size-8 shrink-0 rounded-md">
        <div class="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
          <TypographyText as="span" class="truncate font-semibold text-sidebar-foreground"
            >Limeira Engenharia</TypographyText
          >
          <TypographyText
            as="span"
            size="caption"
            tone="muted"
            class="truncate text-sidebar-foreground/70"
            >{{
              companyLabel
            }}</TypographyText
          >
        </div>
      </div>
    </SidebarHeader>
    <SidebarContent>
      <SidebarGroup>
        <SidebarGroupLabel>Menu</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem v-for="item in items" :key="item.to">
              <SidebarMenuButton
                as-child
                :tooltip="item.label"
                :is-active="isActive(item.to, item.matches)"
              >
                <RouterLink :to="item.to" @click="closeOnMobile">
                  <component :is="item.icon" />
                  <span>{{ item.label }}</span>
                </RouterLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>
    <SidebarFooter v-if="isTeam">
      <Badge variant="brand" class="w-fit group-data-[collapsible=icon]:hidden"
        >Área da equipe</Badge
      >
    </SidebarFooter>
    <SidebarRail />
  </Sidebar>
</template>
