<script setup lang="ts">
import { Avatar, AvatarFallback } from '@components/ui/avatar'
import { Badge } from '@components/ui/badge'
import { TypographyText } from '@components/ui/typography'
import { SIDE } from '@constants/access.constants'
import type { DemoAccount } from '@typings/auth.types'
import { getInitials } from '@utils/format.utils'

defineProps<{ accounts: DemoAccount[]; disabled?: boolean }>()
const emit = defineEmits<{ pick: [email: string] }>()
</script>

<template>
  <div class="flex flex-col gap-3 rounded-lg border border-dashed bg-card p-4">
    <div class="flex items-center justify-between gap-2">
      <TypographyText class="font-semibold">Entrar como (demonstração)</TypographyText>
      <Badge variant="muted">Dados fictícios</Badge>
    </div>
    <TypographyText size="sm" tone="muted">
      Escolha um perfil para ver o portal com as permissões dele.
    </TypographyText>
    <ul class="grid gap-2 sm:grid-cols-2">
      <li v-for="account in accounts" :key="account.email">
        <button
          type="button"
          class="flex w-full items-start gap-3 rounded-md border bg-background p-3 text-left transition-colors hover:border-ring hover:bg-muted/50 disabled:opacity-50"
          :disabled="disabled"
          @click="emit('pick', account.email)"
        >
          <Avatar class="size-9">
            <AvatarFallback>{{ getInitials(account.name) }}</AvatarFallback>
          </Avatar>
          <span class="flex min-w-0 flex-col gap-0.5">
            <TypographyText as="span" size="sm" class="font-semibold">{{
              account.name
            }}</TypographyText>
            <TypographyText as="span" size="caption" tone="primary">
              {{ account.side === SIDE.limeira ? 'Equipe Limeira' : 'Cliente' }} ·
              {{ account.roleLabel }}
            </TypographyText>
            <TypographyText as="span" size="caption" tone="muted">{{
              account.hint
            }}</TypographyText>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
