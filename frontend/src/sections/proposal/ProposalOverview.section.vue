<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ReasonDialog from '@components/common/ReasonDialog.component.vue'
import PricingDialog from '@components/proposal/PricingDialog.component.vue'
import ProposalCard from '@components/proposal/ProposalCard.component.vue'
import RequestCard from '@components/proposal/RequestCard.component.vue'
import { Button } from '@components/ui/button'
import { Input } from '@components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@components/ui/tabs'
import { TypographyTitle } from '@components/ui/typography'
import { useCurrentUser } from '@composables/current-user.composable'
import { PROPOSAL_FILTER, useProposalList } from '@composables/proposal-list.composable'
import { useRequestInbox } from '@composables/request-inbox.composable'
import { PlusIcon, SearchIcon } from '@lucide/vue'
import { RouterLink } from 'vue-router'

const { visible, openRequests, filter, query, isFirstLoad, errorMessage, reload } =
  useProposalList()
const { isTeam } = useCurrentUser()
const inbox = useRequestInbox(reload)

function setFilter(value: string | number): void {
  const next = Object.values(PROPOSAL_FILTER).find((item) => item === value)
  if (next) filter.value = next
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <div v-if="!isTeam" class="flex justify-end">
      <Button as-child>
        <RouterLink to="/propostas/nova"><PlusIcon />Pedir nova proposta</RouterLink>
      </Button>
    </div>

    <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" @retry="reload">
      <div v-if="openRequests.length > 0" class="flex flex-col gap-3">
        <TypographyTitle as="h2" size="sm">{{
          isTeam ? 'Pedidos para responder' : 'Pedidos em análise'
        }}</TypographyTitle>
        <div class="grid gap-3 md:grid-cols-2">
          <RequestCard
            v-for="request in openRequests"
            :key="request.id"
            :request="request"
            :show-client="isTeam"
            :can-answer="isTeam"
            @issue="inbox.startIssue(request)"
            @out-of-scope="inbox.scopeTarget.value = request"
          />
        </div>
      </div>

      <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs :model-value="filter" @update:model-value="setFilter">
            <TabsList>
              <TabsTrigger :value="PROPOSAL_FILTER.all">Todas</TabsTrigger>
              <TabsTrigger :value="PROPOSAL_FILTER.decision">Para decidir</TabsTrigger>
              <TabsTrigger :value="PROPOSAL_FILTER.progress">Em contratação</TabsTrigger>
              <TabsTrigger :value="PROPOSAL_FILTER.closed">Encerradas</TabsTrigger>
            </TabsList>
          </Tabs>
          <div class="relative w-full sm:max-w-xs">
            <SearchIcon
              class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              v-model="query"
              class="pl-9"
              placeholder="Buscar por obra ou número"
              aria-label="Buscar propostas"
            />
          </div>
        </div>
        <AsyncBlock
          :is-loading="false"
          :error="null"
          :is-empty="visible.length === 0"
          empty-title="Nenhuma proposta por aqui"
          :empty-text="
            isTeam
              ? 'As propostas emitidas aparecem nesta lista.'
              : 'Peça uma nova proposta e acompanhe o andamento aqui.'
          "
        >
          <div class="grid gap-4 md:grid-cols-2">
            <ProposalCard
              v-for="proposal in visible"
              :key="proposal.id"
              :proposal="proposal"
              :show-client="isTeam"
            />
          </div>
        </AsyncBlock>
      </div>
    </AsyncBlock>

    <PricingDialog
      v-model:open="inbox.isIssuing.value"
      v-model:area-m2="inbox.pricing.areaM2.value"
      v-model:validity-days="inbox.pricing.validityDays.value"
      v-model:lite="inbox.pricing.lite.value"
      v-model:full="inbox.pricing.full.value"
      v-model:ultra="inbox.pricing.ultra.value"
      v-model:default-plan="inbox.pricing.defaultPlan.value"
      :title="`Preparar proposta: ${inbox.issueTarget.value?.answers.name ?? ''}`"
      description="O cliente recebe os três planos com os valores abaixo e escolhe um."
      confirm-label="Enviar proposta"
      :errors="inbox.pricing.errors.value"
      :pending="inbox.issue.isPending.value"
      :error="inbox.issue.errorMessage.value"
      @confirm="inbox.submitIssue"
    />
    <ReasonDialog
      v-model:open="inbox.isMarkingScope.value"
      title="Marcar como fora do escopo"
      description="O cliente recebe o motivo. Esta ação encerra o pedido."
      label="Motivo"
      confirm-label="Encerrar pedido"
      destructive
      :pending="inbox.outOfScope.isPending.value"
      :error="inbox.outOfScope.errorMessage.value"
      @confirm="inbox.submitOutOfScope"
    />
  </section>
</template>
