<script setup lang="ts">
import ClientFormAside from '@components/client/ClientFormAside.component.vue'
import CompanyFields from '@components/client/CompanyFields.component.vue'
import MasterChange from '@components/client/MasterChange.component.vue'
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import BackTrail from '@components/common/BackTrail.component.vue'
import HeroPanel from '@components/common/HeroPanel.component.vue'
import QuestionLabel from '@components/common/QuestionLabel.component.vue'
import { Button } from '@components/ui/button'
import { Input } from '@components/ui/input'
import { Spinner } from '@components/ui/spinner'
import { TypographyTitle } from '@components/ui/typography'
import { useClientEdit } from '@composables/client-edit.composable'
import { nextTick, toRef, watch } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{ clientId: string }>()

const WHAT_CHANGES = [
  'Nome fantasia e cidade aparecem na plataforma e nas propostas.',
  'O novo Master recebe o convite por e-mail; quem perde o acesso sai na hora.',
  'Tudo fica registrado no histórico dos projetos da empresa.',
]

const router = useRouter()
const {
  company,
  masters,
  others,
  values,
  problem,
  isSaving,
  setRemoved,
  submit,
  isFirstLoad,
  errorMessage,
  reload,
} = useClientEdit(toRef(props, 'clientId'))

const leave = () => router.push({ name: 'clients' })

watch(problem, async (found) => {
  if (!found?.field) return
  await nextTick()
  document.getElementById(`client-${found.field}`)?.focus()
})
</script>

<template>
  <BackTrail parent="Clientes" current="Editar cliente" @back="leave" />

  <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" @retry="reload">
    <div v-if="company" class="flex flex-col gap-4">
      <HeroPanel kicker="Cliente" :title="`Editar ${company.name}`">
        <template #text>
          Cadastro da empresa e quem é o Master dela na Área do cliente. O CNPJ não muda.
        </template>
      </HeroPanel>

      <div class="grid items-start gap-5 min-[56.25rem]:grid-cols-[minmax(0,1fr)_17.5rem]">
        <section class="min-w-0 rounded-sm border bg-card px-4 py-5 sm:px-8 sm:py-7">
          <TypographyTitle size="sm">A empresa</TypographyTitle>
          <form class="flex flex-col gap-2.5" novalidate @submit.prevent="submit">
            <p class="mt-2 body-sm font-bold">CNPJ</p>
            <p>{{ company.cnpj }}</p>

            <QuestionLabel text="Razão social" for="client-legalName" />
            <Input
              id="client-legalName"
              class="max-w-130"
              maxlength="160"
              :aria-invalid="problem?.field === 'legalName'"
              :model-value="values.legalName"
              @update:model-value="values.legalName = String($event)"
            />

            <CompanyFields
              v-model:trade-name="values.tradeName"
              v-model:city="values.city"
              v-model:email-domain="values.emailDomain"
              domain-note="Se o domínio mudar, quem já tem acesso continua com o e-mail atual; pessoas novas só entram com o domínio novo."
              :invalid="problem?.field ?? null"
            />

            <TypographyTitle size="sm" class="mt-6 border-t pt-4.5">
              Master da empresa
            </TypographyTitle>
            <p class="caption text-muted-foreground">
              Use quando o Master sair da empresa ou quando a empresa pedir outro. A empresa precisa
              de pelo menos um Master.
            </p>
            <MasterChange
              v-model:new-master="values.newMaster"
              v-model:existing-id="values.existingId"
              v-model:person="values.person"
              :masters="masters"
              :others="others"
              :removed-ids="values.removedIds"
              :email-domain="values.emailDomain"
              :invalid="problem?.field ?? null"
              @remove="setRemoved"
            />

            <div class="mt-6 flex justify-between gap-3 border-t pt-4.5">
              <Button type="button" variant="outline" @click="leave">Cancelar</Button>
              <Button type="submit" :disabled="isSaving">
                <Spinner v-if="isSaving" />Salvar alterações
              </Button>
            </div>
            <p v-if="problem" role="alert" class="body-sm text-destructive">
              {{ problem.message }}
            </p>
          </form>
        </section>
        <ClientFormAside title="O que muda" :notes="WHAT_CHANGES" />
      </div>
    </div>
  </AsyncBlock>
</template>
