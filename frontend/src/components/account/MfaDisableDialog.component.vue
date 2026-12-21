<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'

defineProps<{
  errors: Partial<Record<'password' | 'code', string>>
  pending: boolean
  error: string | null
}>()
const open = defineModel<boolean>('open', { required: true })
const password = defineModel<string>('password', { required: true })
const code = defineModel<string>('code', { required: true })
const emit = defineEmits<{ submit: [] }>()
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Desativar a verificação em duas etapas?</DialogTitle>
        <DialogDescription>
          Você volta a entrar só com a senha, e os códigos de recuperação deixam de valer.
        </DialogDescription>
      </DialogHeader>
      <form class="flex flex-col gap-4" novalidate @submit.prevent="emit('submit')">
        <Alert v-if="error" variant="destructive">
          <AlertDescription>{{ error }}</AlertDescription>
        </Alert>
        <FieldGroup>
          <Field :data-invalid="Boolean(errors.password)">
            <FieldLabel for="disable-password">Sua senha</FieldLabel>
            <Input
              id="disable-password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              :aria-invalid="Boolean(errors.password)"
            />
            <FieldError :errors="[errors.password]" />
          </Field>
          <Field :data-invalid="Boolean(errors.code)">
            <FieldLabel for="disable-mfa-code">Código de 6 números</FieldLabel>
            <Input
              id="disable-mfa-code"
              v-model="code"
              inputmode="numeric"
              autocomplete="one-time-code"
              :aria-invalid="Boolean(errors.code)"
            />
            <FieldError :errors="[errors.code]" />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button type="button" variant="outline" :disabled="pending" @click="open = false">
            Cancelar
          </Button>
          <Button type="submit" variant="destructive" :disabled="pending">
            <Spinner v-if="pending" />
            Desativar
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
