<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { TypographySubtitle, TypographyTitle } from '@components/ui/typography'
import { useMfaForm } from '@composables/mfa-form.composable'

const props = defineProps<{ challenge: string }>()
const emit = defineEmits<{ verified: []; expired: []; cancel: [] }>()

const { code, errors, submit, isRecovery, toggleRecovery, isPending, errorMessage } = useMfaForm(
  () => props.challenge,
  { onVerified: () => emit('verified'), onExpired: () => emit('expired') },
)
</script>

<template>
  <section class="flex flex-col gap-6">
    <div class="flex flex-col gap-1">
      <TypographyTitle as="h1" size="lg">Verificação em duas etapas</TypographyTitle>
      <TypographySubtitle>
        {{
          isRecovery
            ? 'Use um dos códigos de recuperação que você guardou. Cada um vale uma vez.'
            : 'Digite o código que aparece no seu aplicativo autenticador.'
        }}
      </TypographySubtitle>
    </div>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <Alert v-if="errorMessage" variant="destructive">
        <AlertDescription>{{ errorMessage }}</AlertDescription>
      </Alert>
      <FieldGroup>
        <Field :data-invalid="Boolean(errors.code)">
          <FieldLabel for="mfa-code">
            {{ isRecovery ? 'Código de recuperação' : 'Código de 6 números' }}
          </FieldLabel>
          <Input
            id="mfa-code"
            v-model="code"
            :inputmode="isRecovery ? 'text' : 'numeric'"
            autocomplete="one-time-code"
            :aria-invalid="Boolean(errors.code)"
          />
          <FieldError :errors="[errors.code]" />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" :disabled="isPending">
        <Spinner v-if="isPending" />
        Confirmar
      </Button>
    </form>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <Button variant="link" size="sm" class="px-0" @click="toggleRecovery">
        {{ isRecovery ? 'Usar o aplicativo' : 'Usar um código de recuperação' }}
      </Button>
      <Button variant="link" size="sm" class="px-0" @click="emit('cancel')">Voltar</Button>
    </div>
  </section>
</template>
