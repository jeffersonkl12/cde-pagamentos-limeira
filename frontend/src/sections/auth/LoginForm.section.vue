<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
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
    <TypographyTitle as="h1" size="md">Acessar</TypographyTitle>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <Alert v-if="errorMessage" variant="destructive">
        <AlertDescription>{{ errorMessage }}</AlertDescription>
      </Alert>
      <FieldGroup class="gap-4">
        <Field class="gap-1.5" :data-invalid="Boolean(errors.email)">
          <FieldLabel for="login-email">E-mail</FieldLabel>
          <Input
            id="login-email"
            v-model="email"
            type="email"
            autocomplete="username"
            placeholder="nome@empresa.com.br"
            class="h-12 bg-background focus-visible:bg-card"
            :aria-invalid="Boolean(errors.email)"
          />
          <FieldError :errors="[errors.email]" />
        </Field>
        <Field class="gap-1.5" :data-invalid="Boolean(errors.password)">
          <FieldLabel for="login-password">Senha</FieldLabel>
          <Input
            id="login-password"
            v-model="password"
            type="password"
            autocomplete="current-password"
            class="h-12 bg-background focus-visible:bg-card"
            :aria-invalid="Boolean(errors.password)"
          />
          <FieldError :errors="[errors.password]" />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" class="mt-2 w-full" :disabled="isPending">
        <Spinner v-if="isPending" />
        Entrar
      </Button>
    </form>

    <TypographyText size="sm" tone="muted" class="text-center">
      Esqueceu a senha?
      <Button as-child variant="link" size="sm" class="underline">
        <RouterLink :to="{ name: 'forgot-password' }">Recuperar acesso</RouterLink>
      </Button>
    </TypographyText>
  </section>
</template>
