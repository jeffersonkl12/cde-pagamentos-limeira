<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { TypographySubtitle, TypographyTitle } from '@components/ui/typography'
import { useSetPasswordForm } from '@composables/set-password-form.composable'
import MfaStep from '@sections/auth/MfaStep.section.vue'
import { RouterLink } from 'vue-router'

const {
  token,
  password,
  confirmation,
  errors,
  submit,
  challenge,
  goHome,
  goToLogin,
  isPending,
  errorMessage,
  minLength,
} = useSetPasswordForm()
</script>

<template>
  <MfaStep
    v-if="challenge"
    :challenge="challenge"
    @verified="goHome"
    @expired="goToLogin"
    @cancel="goToLogin"
  />

  <section v-else class="flex flex-col gap-6">
    <div class="flex flex-col gap-1">
      <TypographyTitle as="h1" size="lg">Crie a sua senha</TypographyTitle>
      <TypographySubtitle>Escolha uma senha para entrar no portal.</TypographySubtitle>
    </div>

    <Alert v-if="!token" variant="destructive">
      <AlertDescription>
        Este link está incompleto.
        <RouterLink :to="{ name: 'forgot-password' }" class="underline">Peça um novo</RouterLink> ou
        <RouterLink to="/entrar" class="underline">volte para o início</RouterLink>.
      </AlertDescription>
    </Alert>

    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <Alert v-if="errorMessage" variant="destructive">
        <AlertDescription>
          {{ errorMessage }}
          <RouterLink :to="{ name: 'forgot-password' }" class="underline"
            >Pedir um novo link</RouterLink
          >
        </AlertDescription>
      </Alert>
      <FieldGroup>
        <Field :data-invalid="Boolean(errors.password)">
          <FieldLabel for="new-password">Nova senha</FieldLabel>
          <Input id="new-password" v-model="password" type="password" autocomplete="new-password" />
          <FieldDescription
            >Pelo menos {{ minLength }} caracteres, com letras e números.</FieldDescription
          >
          <FieldError :errors="[errors.password]" />
        </Field>
        <Field :data-invalid="Boolean(errors.confirmation)">
          <FieldLabel for="confirm-password">Repita a senha</FieldLabel>
          <Input
            id="confirm-password"
            v-model="confirmation"
            type="password"
            autocomplete="new-password"
          />
          <FieldError :errors="[errors.confirmation]" />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" :disabled="isPending">
        <Spinner v-if="isPending" />
        Salvar e entrar
      </Button>
    </form>
  </section>
</template>
