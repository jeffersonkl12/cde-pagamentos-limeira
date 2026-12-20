<script setup lang="ts">
import { Alert, AlertDescription } from '@components/ui/alert'
import { Button } from '@components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@components/ui/card'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@components/ui/field'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { useClientForm } from '@composables/client-form.composable'
import { SearchIcon } from '@lucide/vue'
import { RouterLink } from 'vue-router'

const {
  cnpj,
  legalName,
  tradeName,
  city,
  emailDomain,
  errors,
  submit,
  lookup,
  isLooking,
  lookupError,
  isSaving,
  saveError,
} = useClientForm()
</script>

<template>
  <Card class="max-w-2xl">
    <CardHeader>
      <CardTitle>Dados da empresa</CardTitle>
      <CardDescription>Digite o CNPJ e busque os dados. Depois é só conferir.</CardDescription>
    </CardHeader>
    <CardContent>
      <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
        <Alert v-if="saveError || lookupError" variant="destructive">
          <AlertDescription>{{ saveError ?? lookupError }}</AlertDescription>
        </Alert>
        <FieldGroup>
          <Field :data-invalid="Boolean(errors.cnpj)">
            <FieldLabel for="client-cnpj">CNPJ</FieldLabel>
            <div class="flex gap-2">
              <Input
                id="client-cnpj"
                v-model="cnpj"
                inputmode="numeric"
                placeholder="00.000.000/0000-00"
                :aria-invalid="Boolean(errors.cnpj)"
              />
              <Button type="button" variant="outline" :disabled="isLooking" @click="lookup()">
                <Spinner v-if="isLooking" /><SearchIcon v-else />
                Buscar dados
              </Button>
            </div>
            <FieldError :errors="[errors.cnpj]" />
          </Field>
          <Field :data-invalid="Boolean(errors.legalName)">
            <FieldLabel for="client-legal">Razão social</FieldLabel>
            <Input
              id="client-legal"
              v-model="legalName"
              :aria-invalid="Boolean(errors.legalName)"
            />
            <FieldError :errors="[errors.legalName]" />
          </Field>
          <div class="grid gap-4 sm:grid-cols-2">
            <Field :data-invalid="Boolean(errors.tradeName)">
              <FieldLabel for="client-trade">Nome fantasia</FieldLabel>
              <Input
                id="client-trade"
                v-model="tradeName"
                :aria-invalid="Boolean(errors.tradeName)"
              />
              <FieldError :errors="[errors.tradeName]" />
            </Field>
            <Field :data-invalid="Boolean(errors.city)">
              <FieldLabel for="client-city">Cidade</FieldLabel>
              <Input id="client-city" v-model="city" :aria-invalid="Boolean(errors.city)" />
              <FieldError :errors="[errors.city]" />
            </Field>
          </div>
          <Field :data-invalid="Boolean(errors.emailDomain)">
            <FieldLabel for="client-domain">Domínio de e-mail da empresa</FieldLabel>
            <Input
              id="client-domain"
              v-model="emailDomain"
              placeholder="empresa.com.br"
              :aria-invalid="Boolean(errors.emailDomain)"
            />
            <FieldDescription
              >Só e-mails deste domínio podem ser convidados para o portal.</FieldDescription
            >
            <FieldError :errors="[errors.emailDomain]" />
          </Field>
        </FieldGroup>
        <div class="flex flex-wrap justify-end gap-2">
          <Button variant="outline" as-child
            ><RouterLink to="/clientes">Cancelar</RouterLink></Button
          >
          <Button type="submit" :disabled="isSaving"
            ><Spinner v-if="isSaving" />Cadastrar cliente</Button
          >
        </div>
      </form>
    </CardContent>
  </Card>
</template>
