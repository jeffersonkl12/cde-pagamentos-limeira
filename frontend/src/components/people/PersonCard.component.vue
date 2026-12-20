<script setup lang="ts">
import { Avatar, AvatarFallback } from '@components/ui/avatar'
import { Badge } from '@components/ui/badge'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { TypographyText } from '@components/ui/typography'
import { PROJECT_ROLE, PROJECT_ROLE_LABEL, ROLE_LABEL } from '@constants/access.constants'
import type { PersonWithAccess } from '@typings/people.types'
import { getInitials } from '@utils/format.utils'
import { computed } from 'vue'

const props = defineProps<{
  person: PersonWithAccess
  projectNames: Record<string, string>
  isMe: boolean
  canManage: boolean
  showAccess: boolean
  pending: boolean
}>()
const emit = defineEmits<{ resend: []; access: []; toggle: [] }>()

const roleLabel = computed(
  () => ROLE_LABEL[props.person.side][props.person.role] ?? props.person.role,
)
const seesEverything = computed(() => props.person.role !== 'staff')
const accessList = computed(() =>
  Object.entries(props.person.projectRoles).map(([projectId, role]) => ({
    projectId,
    name: props.projectNames[projectId] ?? projectId,
    role,
  })),
)
</script>

<template>
  <Card :class="!person.active && 'opacity-70'">
    <CardContent class="flex flex-col gap-3">
      <div class="flex items-start gap-3">
        <Avatar class="size-10">
          <AvatarFallback>{{ getInitials(person.name) }}</AvatarFallback>
        </Avatar>
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <TypographyText class="font-semibold"
            >{{ person.name }}<template v-if="isMe"> (você)</template></TypographyText
          >
          <TypographyText size="sm" tone="muted" class="break-all">{{
            person.email
          }}</TypographyText>
          <div class="mt-1 flex flex-wrap gap-1">
            <Badge variant="brand">{{ roleLabel }}</Badge>
            <Badge v-if="person.invitationPending" variant="warning">Convite pendente</Badge>
            <Badge v-if="!person.active" variant="muted">Desativada</Badge>
          </div>
        </div>
      </div>

      <div v-if="showAccess" class="flex flex-col gap-1.5">
        <TypographyText size="caption" tone="muted" class="font-semibold uppercase"
          >Projetos que pode abrir</TypographyText
        >
        <ul v-if="accessList.length > 0" class="flex flex-wrap gap-1.5">
          <li v-for="item in accessList" :key="item.projectId" class="max-w-full">
            <Badge
              :variant="item.role === PROJECT_ROLE.coord ? 'brand' : 'muted'"
              class="h-auto max-w-full text-left whitespace-normal"
              >{{ item.name }} · {{ PROJECT_ROLE_LABEL[item.role] }}</Badge
            >
          </li>
        </ul>
        <TypographyText v-else size="sm" tone="muted">
          {{
            seesEverything ? 'Vê todos os projetos da empresa.' : 'Nenhum projeto liberado ainda.'
          }}
        </TypographyText>
      </div>

      <div v-if="canManage" class="flex flex-wrap gap-2 border-t pt-3">
        <Button
          v-if="showAccess"
          size="sm"
          variant="outline"
          :disabled="pending"
          @click="emit('access')"
          >Acesso aos projetos</Button
        >
        <Button
          v-if="person.invitationPending"
          size="sm"
          variant="outline"
          :disabled="pending"
          @click="emit('resend')"
          >Reenviar convite</Button
        >
        <Button
          v-if="!isMe"
          size="sm"
          variant="ghost"
          :disabled="pending"
          @click="emit('toggle')"
          >{{
            person.active ? 'Desativar' : 'Reativar'
          }}</Button
        >
      </div>
    </CardContent>
  </Card>
</template>
