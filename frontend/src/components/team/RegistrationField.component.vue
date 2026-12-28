<script setup lang="ts">
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import { Input } from '@components/ui/input'
import { useId } from 'vue'

/** The CAU or CREA number printed next to the name on documents. */
defineProps<{ hint: string; placeholder: string; invalid: boolean }>()
const registration = defineModel<string>({ required: true })
const inputId = useId()
</script>

<template>
  <QuestionLabel text="Registro profissional" :hint="hint" :for="inputId" />
  <Input
    :id="inputId"
    class="bg-card"
    maxlength="40"
    autocomplete="off"
    :placeholder="placeholder"
    :aria-invalid="invalid"
    :model-value="registration"
    @update:model-value="registration = String($event)"
  />
</template>
