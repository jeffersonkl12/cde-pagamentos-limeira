<script setup lang="ts">
import { Avatar, AvatarFallback } from '@components/ui/avatar'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Switch } from '@components/ui/switch'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { useCurrentUser } from '@composables/current-user.composable'
import { useProfile } from '@composables/profile.composable'
import { ROLE_DESCRIPTION } from '@constants/access.constants'
import type { NotificationPreferences } from '@typings/auth.types'
import { getInitials } from '@utils/format.utils'

const { me, phone, savePhone, isSavingPhone, togglePreference } = useProfile()
const { roleLabel, companyLabel } = useCurrentUser()

const preferenceRows: { key: keyof NotificationPreferences; label: string; hint: string }[] = [
  {
    key: 'email',
    label: 'Receber avisos por e-mail',
    hint: 'Um e-mail quando algo precisar de você.',
  },
  {
    key: 'whats',
    label: 'Receber avisos por WhatsApp',
    hint: 'Mensagem curta no telefone cadastrado.',
  },
  {
    key: 'pend',
    label: 'Lembretes de pendências',
    hint: 'Um lembrete quando um prazo estiver perto.',
  },
  {
    key: 'rev',
    label: 'Novas versões do projeto',
    hint: 'Quando a Limeira compartilhar algo para você ver.',
  },
  {
    key: 'resp',
    label: 'Respostas às suas notas',
    hint: 'Quando a equipe responder o que você escreveu.',
  },
]
</script>

<template>
  <div v-if="me" class="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
    <Card>
      <CardHeader class="flex-row items-center gap-4">
        <Avatar class="size-14">
          <AvatarFallback>{{ getInitials(me.name) }}</AvatarFallback>
        </Avatar>
        <div class="flex min-w-0 flex-col gap-1">
          <TypographyTitle as="h2" size="md">{{ me.name }}</TypographyTitle>
          <div class="flex flex-wrap items-center gap-2">
            <Badge variant="brand">{{ roleLabel }}</Badge>
            <TypographyText as="span" size="sm" tone="muted">{{ companyLabel }}</TypographyText>
          </div>
        </div>
      </CardHeader>
      <CardContent class="flex flex-col gap-4">
        <TypographyText size="sm" tone="muted">{{
          ROLE_DESCRIPTION[me.side][me.role]
        }}</TypographyText>
        <form class="flex flex-col gap-4" @submit.prevent="savePhone()">
          <FieldGroup>
            <Field>
              <FieldLabel for="profile-email">E-mail</FieldLabel>
              <Input id="profile-email" :model-value="me.email" disabled />
            </Field>
            <Field>
              <FieldLabel for="profile-phone">Telefone</FieldLabel>
              <Input id="profile-phone" v-model="phone" type="tel" placeholder="(21) 90000-0000" />
            </Field>
          </FieldGroup>
          <Button type="submit" class="w-fit" :disabled="isSavingPhone">Salvar telefone</Button>
        </form>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>Como você quer ser avisado</CardTitle>
        <CardDescription>As mudanças são salvas na hora.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul class="flex flex-col divide-y">
          <li
            v-for="row in preferenceRows"
            :key="row.key"
            class="flex items-center justify-between gap-4 py-3"
          >
            <div class="flex flex-col">
              <TypographyText :for="row.key" as="label" class="font-semibold">{{
                row.label
              }}</TypographyText>
              <TypographyText size="sm" tone="muted">{{ row.hint }}</TypographyText>
            </div>
            <Switch
              :id="row.key"
              :model-value="me.notificationPreferences[row.key]"
              @update:model-value="togglePreference(row.key, $event)"
            />
          </li>
        </ul>
      </CardContent>
    </Card>
  </div>
</template>
