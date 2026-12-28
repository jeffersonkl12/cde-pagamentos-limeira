<script setup lang="ts">
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import { Input } from '@components/ui/input'

/** Name, e-mail and phone of who becomes the master of a company. */
defineProps<{ emailPlaceholder: string; invalid: string | null }>()
const name = defineModel<string>('name', { required: true })
const email = defineModel<string>('email', { required: true })
const phone = defineModel<string>('phone', { required: true })
</script>

<template>
  <QuestionLabel text="Nome" for="client-masterName" />
  <Input
    id="client-masterName"
    class="max-w-130"
    maxlength="80"
    autocomplete="off"
    placeholder="Ex.: Ana Lima"
    :aria-invalid="invalid === 'masterName'"
    :model-value="name"
    @update:model-value="name = String($event)"
  />

  <QuestionLabel text="E-mail" for="client-masterEmail" />
  <Input
    id="client-masterEmail"
    class="max-w-130"
    type="email"
    inputmode="email"
    maxlength="120"
    autocomplete="off"
    autocapitalize="off"
    :placeholder="emailPlaceholder"
    :aria-invalid="invalid === 'masterEmail'"
    :model-value="email"
    @update:model-value="email = String($event)"
  />

  <QuestionLabel text="Telefone / WhatsApp" hint="opcional" for="client-masterPhone" />
  <Input
    id="client-masterPhone"
    class="max-w-130"
    inputmode="tel"
    maxlength="20"
    autocomplete="off"
    placeholder="(21) 90000-0000"
    :model-value="phone"
    @update:model-value="phone = String($event)"
  />
</template>
