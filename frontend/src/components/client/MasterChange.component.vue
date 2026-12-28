<script setup lang="ts">
import PersonFields from '@components/client/PersonFields.component.vue'
import { Checkbox } from '@components/ui/checkbox'
import { Label } from '@components/ui/label'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import { RadioGroup, RadioGroupItem } from '@components/ui/radio-group'
import { NEW_MASTER, type NewMaster } from '@constants/client.constants'
import type { PersonValues } from '@typings/client-form.types'
import type { ApiUser } from '@typings/register.types'

/** Who stops being master of the company, and who becomes one. */
defineProps<{
  masters: readonly ApiUser[]
  others: readonly { id: string; label: string }[]
  removedIds: readonly string[]
  person: PersonValues
  emailDomain: string
  invalid: string | null
}>()
const newMaster = defineModel<NewMaster>('newMaster', { required: true })
const existingId = defineModel<string>('existingId', { required: true })
const emit = defineEmits<{
  remove: [personId: string, removed: boolean]
  'update:person': [person: PersonValues]
}>()

function choose(value: unknown): void {
  const chosen = Object.values(NEW_MASTER).find((item) => item === value)
  if (chosen) newMaster.value = chosen
}
</script>

<template>
  <fieldset class="mt-3.5 flex flex-col gap-2">
    <legend class="mb-2 body-sm font-bold">
      {{ masters.length === 1 ? 'Master atual' : 'Masters atuais' }}
    </legend>
    <Label v-for="master in masters" :key="master.id" class="items-start gap-2 font-normal">
      <Checkbox
        :model-value="removedIds.includes(master.id)"
        @update:model-value="emit('remove', master.id, $event === true)"
      />
      <span>
        Retirar o acesso de <b>{{ master.name }}</b>
        <span class="caption text-muted-foreground">{{ master.email }}</span>
      </span>
    </Label>
    <p v-if="masters.length === 0" class="body-sm text-muted-foreground">Nenhum Master ativo.</p>
  </fieldset>

  <fieldset class="mt-3.5 flex flex-col gap-2">
    <legend class="mb-2 body-sm font-bold">Novo Master</legend>
    <RadioGroup :model-value="newMaster" class="gap-2" @update:model-value="choose">
      <Label class="gap-2 font-normal"> <RadioGroupItem :value="NEW_MASTER.none" />Nenhum </Label>
      <template v-if="others.length > 0">
        <Label class="gap-2 font-normal">
          <RadioGroupItem :value="NEW_MASTER.existing" />Alguém que já tem acesso:
        </Label>
        <NativeSelect
          v-model="existingId"
          class="ml-6 max-w-124"
          aria-label="Pessoa que passa a ser Master"
        >
          <NativeSelectOption v-for="item in others" :key="item.id" :value="item.id">
            {{ item.label }}
          </NativeSelectOption>
        </NativeSelect>
      </template>
      <Label class="gap-2 font-normal">
        <RadioGroupItem :value="NEW_MASTER.person" />Pessoa nova (recebe o convite por e-mail)
      </Label>
    </RadioGroup>
    <div v-if="newMaster === NEW_MASTER.person" class="ml-6 flex flex-col gap-2.5">
      <PersonFields
        :name="person.name"
        :email="person.email"
        :phone="person.phone"
        :email-placeholder="`nome@${emailDomain}`"
        :invalid="invalid"
        @update:name="emit('update:person', { ...person, name: $event })"
        @update:email="emit('update:person', { ...person, email: $event })"
        @update:phone="emit('update:person', { ...person, phone: $event })"
      />
    </div>
  </fieldset>
</template>
