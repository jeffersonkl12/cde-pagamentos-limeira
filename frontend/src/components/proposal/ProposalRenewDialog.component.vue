<script setup lang="ts">
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import { Field, FieldLabel } from '@components/ui/field'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import { Textarea } from '@components/ui/textarea'
import { RENEWAL_DAYS } from '@constants/proposal.constants'

defineProps<{
  open: boolean
  worksite: string
  pending: boolean
  error: string | null
}>()
const days = defineModel<number>('days', { required: true })
const message = defineModel<string>('message', { required: true })
const emit = defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
  <ConfirmDialog
    :open="open"
    :title="`Renovar validade — ${worksite}`"
    description="Mesmos valores, escopo e condições. Se o cliente quiser mudar algo, ele pede ajustes pela proposta."
    confirm-label="Renovar validade"
    :pending="pending"
    :error="error"
    @update:open="emit('close')"
    @confirm="emit('confirm')"
  >
    <Field>
      <FieldLabel for="renew-days">Nova validade, a partir de hoje</FieldLabel>
      <NativeSelect id="renew-days" v-model="days" class="w-full sm:max-w-48">
        <NativeSelectOption v-for="option in RENEWAL_DAYS" :key="option" :value="option">
          {{ option }} dias
        </NativeSelectOption>
      </NativeSelect>
    </Field>
    <Field>
      <FieldLabel for="renew-message">Mensagem ao cliente (opcional)</FieldLabel>
      <Textarea id="renew-message" v-model="message" rows="2" maxlength="2000" />
    </Field>
  </ConfirmDialog>
</template>
