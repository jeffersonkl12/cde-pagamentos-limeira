<script setup lang="ts">
import EditorActions from '@components/people/EditorActions.component.vue'
import PersonContactFields from '@components/people/PersonContactFields.component.vue'
import RoleChoice from '@components/people/RoleChoice.component.vue'
import FixedIdentity from '@components/team/FixedIdentity.component.vue'
import RegistrationField from '@components/team/RegistrationField.component.vue'
import { Checkbox } from '@components/ui/checkbox'
import { Label } from '@components/ui/label'
import { LIMEIRA_EMAIL_DOMAIN } from '@constants/team.constants'
import type { PersonProblem, RoleOption, StaffForm } from '@typings/people-view.types'

/** A staff member of Limeira: master, manager or coordinator, always with a company e-mail. */
defineProps<{
  isNew: boolean
  roles: readonly RoleOption[]
  isMaster: boolean
  isOnlyMaster: boolean
  canRemove: boolean
  canResend: boolean
  problem: PersonProblem | null
  pending: boolean
}>()
const form = defineModel<StaffForm>('form', { required: true })
const emit = defineEmits<{ save: []; cancel: []; remove: []; resend: [] }>()

function set<Key extends keyof StaffForm>(key: Key, value: StaffForm[Key]): void {
  form.value = { ...form.value, [key]: value }
}
</script>

<template>
  <form
    class="mt-3 flex flex-col gap-2 rounded-sm border bg-background p-3.5"
    novalidate
    @submit.prevent="emit('save')"
  >
    <template v-if="isNew">
      <PersonContactFields
        id-prefix="staff"
        email-label="E-mail"
        :email-hint="`(@${LIMEIRA_EMAIL_DOMAIN})`"
        name-placeholder="Ex.: Eng. Ana Lima"
        :email-placeholder="`nome@${LIMEIRA_EMAIL_DOMAIN}`"
        :invalid="problem?.field ?? null"
        :name="form.name"
        :email="form.email"
        :phone="form.phone"
        @update:name="set('name', $event)"
        @update:email="set('email', $event)"
        @update:phone="set('phone', $event)"
      />
      <p class="caption text-muted-foreground">
        Nome e e-mail são únicos e não mudam depois do cadastro.
      </p>
    </template>
    <FixedIdentity v-else title="Nome e e-mail não mudam" :name="form.name" :detail="form.email" />

    <RoleChoice
      :options="roles"
      :model-value="form.role"
      @update:model-value="set('role', $event)"
    />
    <p v-if="isOnlyMaster" class="caption text-muted-foreground">
      É o único Master da Limeira: para mudar o perfil, defina outro Master antes.
    </p>
    <Label v-if="isMaster && form.role === 'manager'" class="gap-2 font-normal">
      <Checkbox
        :model-value="form.canAddPeople"
        @update:model-value="set('canAddPeople', $event === true)"
      />
      Pode adicionar pessoas
    </Label>
    <RegistrationField
      hint="(opcional: CAU ou CREA, sai junto do nome nos documentos que a pessoa fizer)"
      placeholder="Ex.: CREA-RJ 0000000000"
      :invalid="problem?.field === 'registration'"
      :model-value="form.registration"
      @update:model-value="set('registration', $event)"
    />
    <p class="caption text-muted-foreground">
      Os projetos de cada pessoa vêm das atribuições abaixo: coordenação da Limeira e responsável
      por disciplina.
    </p>

    <p v-if="problem" role="alert" class="body-sm text-destructive">{{ problem.message }}</p>
    <EditorActions
      :save-label="isNew ? 'Adicionar' : 'Salvar'"
      :remove-label="canRemove ? 'Remover acesso' : undefined"
      :can-resend="canResend"
      :pending="pending"
      @remove="emit('remove')"
      @resend="emit('resend')"
      @cancel="emit('cancel')"
    />
  </form>
</template>
