<script setup lang="ts">
import ClientFormAside from '@components/client/ClientFormAside.component.vue'
import ClientRegistered from '@components/client/ClientRegistered.component.vue'
import CompanyFields from '@components/client/CompanyFields.component.vue'
import PersonFields from '@components/client/PersonFields.component.vue'
import BackTrail from '@components/common/BackTrail.component.vue'
import HeroPanel from '@components/common/HeroPanel.component.vue'
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import { Button } from '@components/ui/button'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { TypographyTitle } from '@components/ui/typography'
import { useClientForm } from '@composables/client-form.composable'
import { nextTick, watch } from 'vue'
import { useRouter } from 'vue-router'

const AFTER_REGISTERING = [
  'O Master recebe o convite por e-mail e cria a senha.',
  'Ele cadastra as pessoas da empresa, só com e-mails do domínio.',
  'A empresa já pode pedir propostas pela Área do cliente.',
]

const router = useRouter()
const { values, cnpjState, problem, registered, isSaving, typeDomain, submit, startAnother } =
  useClientForm()

const leave = () => router.push({ name: 'clients' })

// Back to the field the message is about.
watch(problem, async (found) => {
  if (!found?.field) return
  await nextTick()
  document.getElementById(`client-${found.field}`)?.focus()
})
</script>

<template>
  <BackTrail parent="Clientes" current="Novo cliente" @back="leave" />

  <ClientRegistered v-if="registered" v-bind="registered" @leave="leave" @another="startAnother" />

  <template v-else>
    <HeroPanel kicker="Novo cliente" title="Cadastrar uma empresa">
      <template #text>
        Os dados da empresa e de quem será o Master dela na Área do cliente. Leva um minuto.
      </template>
    </HeroPanel>

    <div class="grid items-start gap-5 min-[56.25rem]:grid-cols-[minmax(0,1fr)_17.5rem]">
      <section class="min-w-0 rounded-sm border bg-card px-4 py-5 sm:px-8 sm:py-7">
        <TypographyTitle size="sm">A empresa</TypographyTitle>
        <form class="flex flex-col gap-2.5" novalidate @submit.prevent="submit">
          <QuestionLabel text="CNPJ" for="client-cnpj" />
          <Input
            id="client-cnpj"
            class="max-w-130"
            maxlength="18"
            autocapitalize="characters"
            spellcheck="false"
            placeholder="00.000.000/0000-00"
            :aria-invalid="problem?.field === 'cnpj' || cnpjState === 'invalid'"
            :model-value="values.cnpj"
            @update:model-value="values.cnpj = String($event)"
          />
          <p v-if="cnpjState === 'invalid'" role="status" class="body-sm text-destructive">
            CNPJ inválido: confira os 14 caracteres.
          </p>
          <p v-else-if="cnpjState === 'empty'" class="body-sm text-muted-foreground">
            A razão social é pedida assim que o CNPJ for digitado.
          </p>
          <template v-else>
            <QuestionLabel text="Razão social" for="client-legalName" />
            <Input
              id="client-legalName"
              class="max-w-130"
              maxlength="160"
              :aria-invalid="problem?.field === 'legalName'"
              :model-value="values.legalName"
              @update:model-value="values.legalName = String($event)"
            />
            <p class="caption text-muted-foreground">
              Digite a razão social como está no cartão CNPJ.
            </p>
          </template>

          <CompanyFields
            v-model:trade-name="values.tradeName"
            v-model:city="values.city"
            :email-domain="values.emailDomain"
            trade-name-note="É o nome que aparece na plataforma e nas propostas."
            domain-note="Na Área do cliente, só entram pessoas com e-mail desse domínio. E-mail gratuito (Gmail, Hotmail, Outlook…) não é aceito."
            :invalid="problem?.field ?? null"
            @update:email-domain="typeDomain"
          />

          <TypographyTitle size="sm" class="mt-6 border-t pt-4.5"
            >Master da empresa</TypographyTitle
          >
          <p class="caption text-muted-foreground">
            Quem recebe o primeiro acesso, aprova propostas e cadastra as demais pessoas.
          </p>
          <PersonFields
            v-model:name="values.master.name"
            v-model:email="values.master.email"
            v-model:phone="values.master.phone"
            email-placeholder="nome@construtorahorizonte.com.br"
            :invalid="problem?.field ?? null"
          />

          <div class="mt-6 flex justify-between gap-3 border-t pt-4.5">
            <Button type="button" variant="outline" @click="leave">Cancelar</Button>
            <Button type="submit" :disabled="isSaving">
              <Spinner v-if="isSaving" />Cadastrar cliente
            </Button>
          </div>
          <p v-if="problem" role="alert" class="body-sm text-destructive">{{ problem.message }}</p>
        </form>
      </section>
      <ClientFormAside title="Depois do cadastro" :notes="AFTER_REGISTERING" />
    </div>
  </template>
</template>
