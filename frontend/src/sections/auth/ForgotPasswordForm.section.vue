<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { TypographySubtitle, TypographyTitle } from '@components/ui/typography'
import { useForgotPasswordForm } from '@composables/forgot-password-form.composable'
import { RouterLink } from 'vue-router'

const { email, errors, submit, isSent, isPending, errorMessage } = useForgotPasswordForm()
</script>

<template>
  <section class="flex flex-col gap-6">
    <div class="flex flex-col gap-1">
      <TypographyTitle as="h1" size="lg">Recuperar senha</TypographyTitle>
      <TypographySubtitle>
        Informe o seu e-mail para receber um link de criação de uma nova senha.
      </TypographySubtitle>
    </div>

    <Alert v-if="isSent">
      <AlertDescription>
        Se houver uma conta ativa com esse e-mail, o link chega em alguns minutos. Confira também a
        caixa de spam.
      </AlertDescription>
    </Alert>

    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <Alert v-if="errorMessage" variant="destructive">
        <AlertDescription>{{ errorMessage }}</AlertDescription>
      </Alert>
      <FieldGroup>
        <Field :data-invalid="Boolean(errors.email)">
          <FieldLabel for="forgot-email">E-mail</FieldLabel>
          <Input
            id="forgot-email"
            v-model="email"
            type="email"
            autocomplete="username"
            placeholder="voce@empresa.com.br"
            :aria-invalid="Boolean(errors.email)"
          />
          <FieldError :errors="[errors.email]" />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" :disabled="isPending">
        <Spinner v-if="isPending" />
        Enviar link
      </Button>
    </form>

    <Button as-child variant="link" size="sm" class="self-start px-0">
      <RouterLink :to="{ name: 'login' }">Voltar para a entrada</RouterLink>
    </Button>
  </section>
</template>
