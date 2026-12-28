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
import { getInitials } from '@utils/format.utils'
import { useRouter } from 'vue-router'

const router = useRouter()
const { me, roleLabel } = useCurrentUser()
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
      <Button variant="avatar" size="icon" aria-label="Menu da conta">
        {{ getInitials(me.name) }}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-75">
      <DropdownMenuLabel class="flex items-center gap-3">
        <Avatar class="size-12">
          <AvatarFallback class="bg-chip font-bold">{{ getInitials(me.name) }}</AvatarFallback>
        </Avatar>
        <span class="flex min-w-0 flex-col gap-0.5">
          <TypographyText as="span" size="sm" class="font-bold">{{ me.name }}</TypographyText>
          <TypographyText as="span" size="caption" tone="muted" class="truncate font-normal">{{
            me.email
          }}</TypographyText>
          <span class="chip-text text-primary">{{ roleLabel }}</span>
        </span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem @select="router.push('/perfil')">Meu perfil</DropdownMenuItem>
      <DropdownMenuItem class="font-bold text-primary focus:text-primary" @select="leave()">
        Sair
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
