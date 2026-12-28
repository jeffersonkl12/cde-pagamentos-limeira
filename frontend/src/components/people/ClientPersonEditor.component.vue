<script setup lang="ts">
import EditorActions from '@components/people/EditorActions.component.vue'
import PersonContactFields from '@components/people/PersonContactFields.component.vue'
import ProjectRoleList from '@components/people/ProjectRoleList.component.vue'
import RoleChoice from '@components/people/RoleChoice.component.vue'
import { Checkbox } from '@components/ui/checkbox'
import { Label } from '@components/ui/label'
import type { UserRole } from '@constants/access.constants'
import type {
  PersonForm,
  PersonProblem,
  ProjectChoice,
  RoleOption,
} from '@typings/people-view.types'
import { computed } from 'vue'

defineProps<{
  isNew: boolean
  domain: string
  roles: readonly RoleOption[]
  projects: readonly ProjectChoice[]
  /** Only the master says what each person does in each project. */
  canAssign: boolean
  isOnlyMaster: boolean
  canRemove: boolean
  canResend: boolean
  problem: PersonProblem | null
  pending: boolean
  warning: (coordinator: string) => string
}>()
const form = defineModel<PersonForm>('form', { required: true })
const emit = defineEmits<{ save: []; cancel: []; remove: []; resend: [] }>()

const takesProjects = computed(() => form.value.role === 'staff' || form.value.role === 'master')

function set<Key extends keyof PersonForm>(key: Key, value: PersonForm[Key]): void {
  form.value = { ...form.value, [key]: value }
}

function setRole(role: UserRole): void {
  // A master is never left without access to a project.
  const marks =
    role === 'master'
      ? Object.fromEntries(
          Object.entries(form.value.marks).map(([id, mark]) => [
            id,
            mark === 'none' ? 'ver' : mark,
          ]),
        )
      : form.value.marks
  form.value = { ...form.value, role, marks }
}
</script>

<template>
  <form
    class="mt-3 flex flex-col gap-2 rounded-sm border bg-background p-3.5"
    novalidate
    @submit.prevent="emit('save')"
  >
    <PersonContactFields
      v-if="isNew"
      id-prefix="person"
      email-label="E-mail da empresa"
      :email-placeholder="`nome@${domain}`"
      :invalid="problem?.field ?? null"
      :name="form.name"
      :email="form.email"
      :phone="form.phone"
      @update:name="set('name', $event)"
      @update:email="set('email', $event)"
      @update:phone="set('phone', $event)"
    >
      <template #email-help>
        <p class="caption text-muted-foreground">
          Só entram e-mails <b>@{{ domain }}</b>. A pessoa recebe o convite por e-mail para criar a
          senha.
        </p>
      </template>
    </PersonContactFields>

    <RoleChoice :options="roles" :model-value="form.role" @update:model-value="setRole" />
    <p v-if="isOnlyMaster" class="caption text-muted-foreground">
      É o único Master da empresa: para mudar o perfil, defina outro Master antes.
    </p>

    <template v-if="takesProjects && projects.length > 0">
      <ProjectRoleList
        v-if="canAssign"
        :projects="projects"
        :is-master="form.role === 'master'"
        :warning="warning"
        :model-value="form.marks"
        @update:model-value="set('marks', $event)"
      />
      <p v-else class="caption text-muted-foreground">
        Os projetos desta pessoa são liberados pelo Master.
      </p>
    </template>
    <p v-if="form.role === 'manager'" class="caption text-muted-foreground">
      A Gerência acompanha todos os projetos, inclusive os que entrarem depois, sem precisar de
      liberação. Não faz notas, não aprova e não vê valores.
    </p>
    <p v-if="form.role === 'finance'" class="caption text-muted-foreground">
      O Financeiro vê as propostas e pede ajustes; aprovar propostas e assinar contratos é do
      Master.
    </p>
    <Label v-if="canAssign && form.role === 'manager'" class="gap-2 font-normal">
      <Checkbox
        :model-value="form.canAddPeople"
        @update:model-value="set('canAddPeople', $event === true)"
      />
      Pode adicionar pessoas da empresa
    </Label>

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
