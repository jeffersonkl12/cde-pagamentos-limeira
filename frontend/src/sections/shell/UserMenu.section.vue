<script setup lang="ts">
import { Avatar, AvatarFallback } from '@components/ui/avatar'
import { Button } from '@components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@components/ui/dropdown-menu'
import { TypographyText } from '@components/ui/typography'
import { useAction } from '@composables/action.composable'
import { useAuth } from '@composables/auth.composable'
import { useCurrentUser } from '@composables/current-user.composable'
import { LogOutIcon, UserRoundIcon } from '@lucide/vue'
import { getInitials } from '@utils/format.utils'
import { useRouter } from 'vue-router'

const router = useRouter()
const { me, roleLabel, companyLabel } = useCurrentUser()
const { signOut } = useAuth()

// A failed sign-out keeps the person on the screen: the session is still open on the server.
const { run: leave } = useAction(async () => {
  await signOut()
  await router.push({ name: 'login' })
})
</script>

<template>
  <DropdownMenu v-if="me">
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" class="h-10 gap-2 px-2" aria-label="Menu da conta">
        <Avatar class="size-8">
          <AvatarFallback>{{ getInitials(me.name) }}</AvatarFallback>
        </Avatar>
        <span class="hidden min-w-0 flex-col items-start leading-tight md:flex">
          <TypographyText as="span" size="sm" class="font-semibold">{{ me.name }}</TypographyText>
          <TypographyText as="span" size="caption" tone="muted">{{ roleLabel }}</TypographyText>
        </span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-60">
      <DropdownMenuLabel class="flex flex-col gap-0.5">
        <TypographyText as="span" size="sm" class="font-semibold">{{ me.name }}</TypographyText>
        <TypographyText as="span" size="caption" tone="muted"
          >{{ companyLabel }} · {{ roleLabel }}</TypographyText
        >
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem @select="router.push('/perfil')">
        <UserRoundIcon />
        Meu perfil
      </DropdownMenuItem>
      <DropdownMenuItem @select="leave()">
        <LogOutIcon />
        Sair
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
