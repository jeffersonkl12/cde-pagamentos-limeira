<script setup lang="ts">
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import { Input } from '@components/ui/input'

/** Trade name, city and e-mail domain, the same on registration and on edit. */
defineProps<{ domainNote: string; tradeNameNote?: string; invalid: string | null }>()
const tradeName = defineModel<string>('tradeName', { required: true })
const city = defineModel<string>('city', { required: true })
const emailDomain = defineModel<string>('emailDomain', { required: true })
</script>

<template>
  <QuestionLabel text="Nome fantasia" for="client-tradeName" />
  <Input
    id="client-tradeName"
    class="max-w-130"
    maxlength="80"
    autocomplete="organization"
    placeholder="Ex.: Construtora Horizonte"
    :aria-invalid="invalid === 'tradeName'"
    :model-value="tradeName"
    @update:model-value="tradeName = String($event)"
  />
  <p v-if="tradeNameNote" class="caption text-muted-foreground">{{ tradeNameNote }}</p>

  <QuestionLabel text="Cidade" for="client-city" />
  <Input
    id="client-city"
    class="max-w-130"
    maxlength="80"
    placeholder="Ex.: Rio de Janeiro, RJ"
    :aria-invalid="invalid === 'city'"
    :model-value="city"
    @update:model-value="city = String($event)"
  />

  <QuestionLabel text="Domínio de e-mail da empresa" for="client-emailDomain" />
  <div class="flex max-w-130 items-center gap-1.5">
    <span aria-hidden="true">@</span>
    <Input
      id="client-emailDomain"
      maxlength="80"
      autocapitalize="off"
      spellcheck="false"
      placeholder="construtorahorizonte.com.br"
      :aria-invalid="invalid === 'emailDomain'"
      :model-value="emailDomain"
      @update:model-value="emailDomain = String($event)"
    />
  </div>
  <p class="caption text-muted-foreground">{{ domainNote }}</p>
</template>
