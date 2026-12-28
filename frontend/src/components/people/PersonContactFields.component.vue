<script setup lang="ts">
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import { Input } from '@components/ui/input'

/** Name, e-mail and phone of someone who is being added. */
defineProps<{
  idPrefix: string
  emailLabel: string
  emailHint?: string
  namePlaceholder?: string
  emailPlaceholder: string
  invalid: string | null
}>()
const name = defineModel<string>('name', { required: true })
const email = defineModel<string>('email', { required: true })
const phone = defineModel<string>('phone', { required: true })
</script>

<template>
  <QuestionLabel text="Nome" :for="`${idPrefix}-name`" />
  <Input
    :id="`${idPrefix}-name`"
    class="bg-card"
    maxlength="80"
    autocomplete="off"
    :placeholder="namePlaceholder"
    :aria-invalid="invalid === 'name'"
    :model-value="name"
    @update:model-value="name = String($event)"
  />
  <QuestionLabel :text="emailLabel" :hint="emailHint" :for="`${idPrefix}-email`" />
  <Input
    :id="`${idPrefix}-email`"
    class="bg-card"
    type="email"
    inputmode="email"
    maxlength="120"
    autocomplete="off"
    autocapitalize="off"
    :placeholder="emailPlaceholder"
    :aria-invalid="invalid === 'email'"
    :model-value="email"
    @update:model-value="email = String($event)"
  />
  <slot name="email-help" />
  <QuestionLabel text="Telefone / WhatsApp" hint="(opcional)" :for="`${idPrefix}-phone`" />
  <Input
    :id="`${idPrefix}-phone`"
    class="bg-card"
    inputmode="tel"
    maxlength="20"
    autocomplete="off"
    :model-value="phone"
    @update:model-value="phone = String($event)"
  />
</template>
