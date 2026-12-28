<script setup lang="ts">
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import { Label } from '@components/ui/label'
import { RadioGroup, RadioGroupItem } from '@components/ui/radio-group'
import type { UserRole } from '@constants/access.constants'
import type { RoleOption } from '@typings/people-view.types'
import { useId } from 'vue'

/** The profile of a person, each with what it allows. */
const props = defineProps<{ options: readonly RoleOption[] }>()
const role = defineModel<UserRole>({ required: true })
const labelId = useId()

function choose(value: unknown): void {
  const chosen = props.options.find((option) => option.value === value)
  if (chosen) role.value = chosen.value
}
</script>

<template>
  <QuestionLabel :id="labelId" text="Perfil" />
  <RadioGroup
    :model-value="role"
    class="gap-1.5"
    :aria-labelledby="labelId"
    @update:model-value="choose"
  >
    <Label
      v-for="option in options"
      :key="option.value"
      class="items-start gap-2.5 rounded-sm border bg-card px-2.5 py-2 font-normal"
    >
      <RadioGroupItem :value="option.value" :disabled="option.disabled" class="mt-0.5" />
      <span>
        <span class="block body-sm font-bold">{{ option.label }}</span>
        <span class="block caption text-muted-foreground">{{ option.description }}</span>
      </span>
    </Label>
  </RadioGroup>
</template>
