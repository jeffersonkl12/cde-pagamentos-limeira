<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { TypographySubtitle, TypographyTitle } from '@components/ui/typography'
import { useLoginForm } from '@composables/login-form.composable'
import MfaStep from '@sections/auth/MfaStep.section.vue'
import { RouterLink } from 'vue-router'

const { email, password, errors, submit, challenge, goNext, restart, isPending, errorMessage } =
  useLoginForm()
</script>

<template>
  <MfaStep
    v-if="challenge"
    :challenge="challenge"
    @verified="goNext"
    @expired="restart"
    @cancel="restart"
  />

  <section v-else class="flex flex-col gap-6">
    <div class="flex flex-col gap-1">
      <TypographyTitle as="h1" size="lg">Entrar no portal</TypographyTitle>
      <TypographySubtitle>Use o e-mail e a senha que você recebeu da Limeira.</TypographySubtitle>
    </div>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <Alert v-if="errorMessage" variant="destructive">
        <AlertDescription>{{ errorMessage }}</AlertDescription>
      </Alert>
      <FieldGroup>
        <Field :data-invalid="Boolean(errors.email)">
          <FieldLabel for="login-email">E-mail</FieldLabel>
          <Input
            id="login-email"
            v-model="email"
            type="email"
            autocomplete="username"
            placeholder="voce@empresa.com.br"
            :aria-invalid="Boolean(errors.email)"
          />
          <FieldError :errors="[errors.email]" />
        </Field>
        <Field :data-invalid="Boolean(errors.password)">
          <FieldLabel for="login-password">Senha</FieldLabel>
          <Input
            id="login-password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            :aria-invalid="Boolean(errors.password)"
          />
          <FieldError :errors="[errors.password]" />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" :disabled="isPending">
        <Spinner v-if="isPending" />
        Entrar
      </Button>
    </form>

    <Button as-child variant="link" size="sm" class="self-start px-0">
      <RouterLink :to="{ name: 'forgot-password' }">Esqueci minha senha</RouterLink>
    </Button>
  </section>
</template>
