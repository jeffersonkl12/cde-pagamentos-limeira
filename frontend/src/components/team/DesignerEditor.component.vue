<script setup lang="ts">
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import EditorActions from '@components/people/EditorActions.component.vue'
import FixedIdentity from '@components/team/FixedIdentity.component.vue'
import RegistrationField from '@components/team/RegistrationField.component.vue'
import { Input } from '@components/ui/input'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import { TRAININGS } from '@constants/team.constants'
import type { DesignerForm, PersonProblem } from '@typings/people-view.types'

/** A designer signs documents and has no account. */
defineProps<{
  isNew: boolean
  canRemove: boolean
  problem: PersonProblem | null
  pending: boolean
}>()
const form = defineModel<DesignerForm>('form', { required: true })
const emit = defineEmits<{ save: []; cancel: []; remove: [] }>()

function set<Key extends keyof DesignerForm>(key: Key, value: DesignerForm[Key]): void {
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
      <QuestionLabel text="Nome" for="designer-name" />
      <Input
        id="designer-name"
        class="bg-card"
        maxlength="80"
        autocomplete="off"
        placeholder="Ex.: Ana Lima (Arq. ou Eng. entra pela formação)"
        :aria-invalid="problem?.field === 'name'"
        :model-value="form.name"
        @update:model-value="set('name', String($event))"
      />
      <QuestionLabel text="Formação" for="designer-training" />
      <NativeSelect
        id="designer-training"
        :model-value="form.training"
        @update:model-value="set('training', String($event))"
      >
        <NativeSelectOption v-for="training in TRAININGS" :key="training" :value="training">
          {{ training }}
        </NativeSelectOption>
      </NativeSelect>
      <QuestionLabel
        text="E-mail"
        hint="(opcional, só para contato interno: não dá acesso)"
        for="designer-email"
      />
      <Input
        id="designer-email"
        class="bg-card"
        type="email"
        inputmode="email"
        maxlength="120"
        autocomplete="off"
        autocapitalize="off"
        :aria-invalid="problem?.field === 'email'"
        :model-value="form.email"
        @update:model-value="set('email', String($event))"
      />
      <p class="caption text-muted-foreground">Nome e formação não mudam depois do cadastro.</p>
    </template>
    <template v-else>
      <FixedIdentity title="Nome e e-mail não mudam" :name="form.name" :detail="form.email" />
      <p class="caption text-muted-foreground">{{ form.training }}</p>
    </template>

    <RegistrationField
      hint="(CAU ou CREA: sai junto do nome nos documentos)"
      placeholder="Ex.: CAU A00000-0 ou CREA-RJ 0000000000"
      :invalid="problem?.field === 'registration'"
      :model-value="form.registration"
      @update:model-value="set('registration', $event)"
    />
    <p class="caption text-muted-foreground">
      O projetista não entra na plataforma e não tem contato com o cliente: o nome e o registro dele
      aparecem só nos documentos que fez. O cliente fala com o coordenador.
    </p>

    <p v-if="problem" role="alert" class="body-sm text-destructive">{{ problem.message }}</p>
    <EditorActions
      :save-label="isNew ? 'Adicionar' : 'Salvar'"
      :remove-label="canRemove ? 'Remover projetista' : undefined"
      :pending="pending"
      @remove="emit('remove')"
      @cancel="emit('cancel')"
    />
  </form>
</template>
