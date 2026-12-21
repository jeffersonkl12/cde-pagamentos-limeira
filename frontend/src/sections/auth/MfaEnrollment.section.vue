<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { TypographySubtitle, TypographyText, TypographyTitle } from '@components/ui/typography'
import { useMfaEnrollment } from '@composables/mfa-enrollment.composable'
import { CopyIcon } from '@lucide/vue'

const {
  setup,
  groupedSecret,
  recoveryCodes,
  isRequired,
  code,
  errors,
  start,
  isStarting,
  startError,
  submit,
  isConfirming,
  confirmError,
  copy,
  isCopied,
  goNext,
  leave,
} = useMfaEnrollment()
</script>

<template>
  <section v-if="recoveryCodes.length > 0" class="flex flex-col gap-6">
    <div class="flex flex-col gap-1">
      <TypographyTitle as="h1" size="lg">Guarde os códigos de recuperação</TypographyTitle>
      <TypographySubtitle>
        A verificação em duas etapas está ativa. Se você perder o celular, cada um destes códigos
        entra no lugar do aplicativo, uma única vez.
      </TypographySubtitle>
    </div>
    <Alert>
      <AlertDescription>Eles não serão mostrados de novo.</AlertDescription>
    </Alert>
    <ul class="grid grid-cols-2 gap-2 rounded-xl border bg-card p-4" aria-label="Códigos">
      <li v-for="recoveryCode in recoveryCodes" :key="recoveryCode" class="text-center">
        <TypographyText as="span" class="font-mono">{{ recoveryCode }}</TypographyText>
      </li>
    </ul>
    <Button variant="outline" @click="copy(recoveryCodes.join('\n'))">
      <CopyIcon />
      {{ isCopied ? 'Copiado' : 'Copiar códigos' }}
    </Button>
    <Button size="lg" @click="goNext">Já guardei os códigos</Button>
  </section>

  <section v-else class="flex flex-col gap-6">
    <div class="flex flex-col gap-1">
      <TypographyTitle as="h1" size="lg">Ative a verificação em duas etapas</TypographyTitle>
      <TypographySubtitle>
        {{
          isRequired
            ? 'O prazo acabou: para continuar usando o portal, ative a verificação.'
            : 'Além da senha, você vai entrar com um código do seu celular.'
        }}
      </TypographySubtitle>
    </div>

    <template v-if="!setup">
      <TypographyText>
        Instale no celular um aplicativo autenticador, como Google Authenticator ou Microsoft
        Authenticator, e depois continue.
      </TypographyText>
      <Alert v-if="startError" variant="destructive">
        <AlertDescription>{{ startError }}</AlertDescription>
      </Alert>
      <Button size="lg" :disabled="isStarting" @click="start()">
        <Spinner v-if="isStarting" />
        Continuar
      </Button>
    </template>

    <template v-else>
      <div class="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <TypographyText size="sm">
          No aplicativo, adicione uma conta escolhendo "inserir chave de configuração" e digite a
          chave abaixo. Se o aplicativo estiver neste aparelho, use o atalho.
        </TypographyText>
        <TypographyText class="font-mono font-semibold break-all">
          {{ groupedSecret }}
        </TypographyText>
        <div class="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" @click="copy(setup.secret)">
            <CopyIcon />
            {{ isCopied ? 'Copiado' : 'Copiar chave' }}
          </Button>
          <Button as-child variant="outline" size="sm">
            <a :href="setup.otpauthUri">Abrir no aplicativo</a>
          </Button>
        </div>
      </div>

      <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
        <Alert v-if="confirmError" variant="destructive">
          <AlertDescription>{{ confirmError }}</AlertDescription>
        </Alert>
        <FieldGroup>
          <Field :data-invalid="Boolean(errors.code)">
            <FieldLabel for="enrollment-code">Código de 6 números</FieldLabel>
            <Input
              id="enrollment-code"
              v-model="code"
              inputmode="numeric"
              autocomplete="one-time-code"
              :aria-invalid="Boolean(errors.code)"
            />
            <FieldError :errors="[errors.code]" />
          </Field>
        </FieldGroup>
        <Button type="submit" size="lg" :disabled="isConfirming">
          <Spinner v-if="isConfirming" />
          Ativar
        </Button>
      </form>
    </template>

    <Button v-if="isRequired" variant="link" size="sm" class="self-start px-0" @click="leave()">
      Sair
    </Button>
    <Button v-else variant="link" size="sm" class="self-start px-0" @click="goNext">
      Agora não
    </Button>
  </section>
</template>
