<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Checkbox } from '@components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { NativeSelect, NativeSelectOption } from '@components/ui/native-select'
import { Spinner } from '@components/ui/spinner'
import { TypographyText } from '@components/ui/typography'
import {
  ROLE_DESCRIPTION,
  ROLE_LABEL,
  SIDE,
  type Side,
  type UserRole,
} from '@constants/access.constants'
import { computed } from 'vue'

const props = defineProps<{
  side: Side
  errors: Partial<Record<'name' | 'email' | 'phone' | 'role', string>>
  pending: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { required: true })
const name = defineModel<string>('name', { required: true })
const email = defineModel<string>('email', { required: true })
const phone = defineModel<string>('phone', { required: true })
const role = defineModel<UserRole>('role', { required: true })
const canAddPeople = defineModel<boolean>('canAddPeople', { required: true })
const emit = defineEmits<{ submit: [] }>()

const roleOptions = computed(() =>
  Object.entries(ROLE_LABEL[props.side]).map(([value, label]) => ({ value, label })),
)
const roleHint = computed(() => ROLE_DESCRIPTION[props.side][role.value] ?? '')
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Convidar pessoa</DialogTitle>
        <DialogDescription
          >A pessoa recebe um e-mail para escolher a própria senha.</DialogDescription
        >
      </DialogHeader>
      <form class="flex flex-col gap-4" novalidate @submit.prevent="emit('submit')">
        <Alert v-if="error" variant="destructive"
          ><AlertDescription>{{ error }}</AlertDescription></Alert
        >
        <FieldGroup>
          <Field :data-invalid="Boolean(errors.name)">
            <FieldLabel for="invite-name">Nome completo</FieldLabel>
            <Input id="invite-name" v-model="name" :aria-invalid="Boolean(errors.name)" />
            <FieldError :errors="[errors.name]" />
          </Field>
          <Field :data-invalid="Boolean(errors.email)">
            <FieldLabel for="invite-email">E-mail</FieldLabel>
            <Input
              id="invite-email"
              v-model="email"
              type="email"
              :aria-invalid="Boolean(errors.email)"
            />
            <FieldError :errors="[errors.email]" />
          </Field>
          <Field>
            <FieldLabel for="invite-phone">Telefone (opcional)</FieldLabel>
            <Input id="invite-phone" v-model="phone" type="tel" />
          </Field>
          <Field :data-invalid="Boolean(errors.role)">
            <FieldLabel for="invite-role">Perfil</FieldLabel>
            <NativeSelect id="invite-role" v-model="role" class="w-full">
              <NativeSelectOption
                v-for="option in roleOptions"
                :key="option.value"
                :value="option.value"
                >{{
                  option.label
                }}</NativeSelectOption
              >
            </NativeSelect>
            <FieldDescription>{{ roleHint }}</FieldDescription>
            <FieldError :errors="[errors.role]" />
          </Field>
          <label
            v-if="side === SIDE.client && role === 'manager'"
            for="invite-can-add"
            class="flex cursor-pointer items-start gap-3"
          >
            <Checkbox
              id="invite-can-add"
              class="mt-0.5"
              :model-value="canAddPeople"
              @update:model-value="(value) => (canAddPeople = value === true)"
            />
            <TypographyText as="span" size="sm"
              >Pode convidar outras pessoas da empresa</TypographyText
            >
          </label>
        </FieldGroup>
        <DialogFooter>
          <Button type="button" variant="outline" :disabled="pending" @click="open = false"
            >Cancelar</Button
          >
          <Button type="submit" :disabled="pending"
            ><Spinner v-if="pending" />Enviar convite</Button
          >
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
