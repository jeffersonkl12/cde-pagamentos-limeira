<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import PersonCard from '@components/people/PersonCard.component.vue'
import PersonInviteDialog from '@components/people/PersonInviteDialog.component.vue'
import ProjectAccessDialog from '@components/people/ProjectAccessDialog.component.vue'
import { Button } from '@components/ui/button'
import { usePeople } from '@composables/people.composable'
import { usePersonInvite } from '@composables/person-invite.composable'
import { SIDE } from '@constants/access.constants'
import { PlusIcon } from '@lucide/vue'
import type { PersonWithAccess } from '@typings/people.types'
import { computed, ref, toRef } from 'vue'

const props = defineProps<{ clientId: string | null }>()
const clientId = toRef(props, 'clientId')

const {
  me,
  canManagePeople,
  people,
  projects,
  isFirstLoad,
  errorMessage,
  reload,
  accessPersonId,
  accessPerson,
  resend,
  toggleActive,
  changeAccess,
} = usePeople(clientId)

const invite = usePersonInvite(clientId, reload)
const isInviting = ref(false)
const isAccessOpen = computed({
  get: () => accessPersonId.value !== null,
  set: (value: boolean) => {
    if (!value) accessPersonId.value = null
  },
})
const toggling = ref<PersonWithAccess | null>(null)
const isConfirmingToggle = computed({
  get: () => toggling.value !== null,
  set: (value: boolean) => {
    if (!value) toggling.value = null
  },
})

const projectNames = computed(() =>
  Object.fromEntries(projects.value.map((project) => [project.id, project.worksite])),
)
const isBusy = computed(
  () => resend.isPending.value || toggleActive.isPending.value || changeAccess.isPending.value,
)

function openInvite(): void {
  invite.reset()
  invite.clearError()
  isInviting.value = true
}

async function submitInvite(): Promise<void> {
  if (await invite.submit()) isInviting.value = false
}

async function confirmToggle(): Promise<void> {
  const person = toggling.value
  if (person && (await toggleActive.run(person))) toggling.value = null
}
</script>

<template>
  <section class="flex flex-col gap-4">
    <div v-if="canManagePeople" class="flex justify-end">
      <Button @click="openInvite"><PlusIcon />Convidar pessoa</Button>
    </div>
    <AsyncBlock
      :is-loading="isFirstLoad"
      :error="errorMessage"
      :is-empty="people.length === 0"
      empty-title="Ninguém por aqui ainda"
      empty-text="Convide as pessoas que vão acompanhar os projetos."
      @retry="reload"
    >
      <div class="grid gap-4 md:grid-cols-2">
        <PersonCard
          v-for="person in people"
          :key="person.id"
          :person="person"
          :project-names="projectNames"
          :is-me="person.id === me?.id"
          :can-manage="canManagePeople"
          :show-access="clientId !== null"
          :pending="isBusy"
          @resend="resend.run(person.id)"
          @access="accessPersonId = person.id"
          @toggle="toggling = person"
        />
      </div>
    </AsyncBlock>

    <PersonInviteDialog
      v-model:open="isInviting"
      v-model:name="invite.name.value"
      v-model:email="invite.email.value"
      v-model:phone="invite.phone.value"
      v-model:role="invite.role.value"
      v-model:can-add-people="invite.canAddPeople.value"
      :side="clientId ? SIDE.client : SIDE.limeira"
      :errors="invite.errors.value"
      :pending="invite.isPending.value"
      :error="invite.errorMessage.value"
      @submit="submitInvite"
    />
    <ProjectAccessDialog
      v-model:open="isAccessOpen"
      :person-name="accessPerson?.name ?? ''"
      :projects="projects"
      :roles="accessPerson?.projectRoles ?? {}"
      :pending="changeAccess.isPending.value"
      @change="
        (projectId, role) => accessPerson && changeAccess.run(accessPerson.id, projectId, role)
      "
    />
    <ConfirmDialog
      v-model:open="isConfirmingToggle"
      :title="toggling?.active ? `Desativar ${toggling?.name}?` : `Reativar ${toggling?.name}?`"
      :description="
        toggling?.active
          ? 'A pessoa deixa de conseguir entrar no portal. Você pode reativar depois.'
          : 'A pessoa volta a conseguir entrar no portal.'
      "
      :confirm-label="toggling?.active ? 'Desativar' : 'Reativar'"
      :destructive="toggling?.active"
      :pending="toggleActive.isPending.value"
      :error="toggleActive.errorMessage.value"
      @confirm="confirmToggle"
    />
  </section>
</template>
