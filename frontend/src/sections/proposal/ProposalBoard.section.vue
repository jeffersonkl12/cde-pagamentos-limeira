<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ListFilters from '@components/common/ListFilters.component.vue'
import ReasonDialog from '@components/common/ReasonDialog.component.vue'
import PricingDialog from '@components/proposal/PricingDialog.component.vue'
import ProposalDecisionDialog from '@components/proposal/ProposalDecisionDialog.component.vue'
import ProposalListCard from '@components/proposal/ProposalListCard.component.vue'
import ProposalReaderDialog from '@components/proposal/ProposalReaderDialog.component.vue'
import ProposalRenewDialog from '@components/proposal/ProposalRenewDialog.component.vue'
import RequestDetailsDialog from '@components/proposal/RequestDetailsDialog.component.vue'
import { Button } from '@components/ui/button'
import { Card, CardContent } from '@components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@components/ui/tabs'
import { TypographyText, TypographyTitle } from '@components/ui/typography'
import { useProposalActions } from '@composables/proposal-actions.composable'
import { useProposalBoard } from '@composables/proposal-board.composable'
import { useProposalDecision } from '@composables/proposal-decision.composable'
import { useRequestDraft } from '@composables/request-draft.composable'
import { PROPOSAL_SEGMENT } from '@constants/proposal.constants'
import type { ProposalActionKey, ProposalCardView } from '@typings/proposal-view.types'
import { watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

/** What an address points at: a proposal opens in the reader, a request shows its details. */
const props = defineProps<{ openId?: string; openRequestId?: string }>()
const router = useRouter()

const board = useProposalBoard()
const {
  viewer,
  segment,
  segments,
  query,
  filters,
  visible,
  inSegment,
  resultText,
  isFirstLoad,
  errorMessage,
  reload,
} = board
const decision = useProposalDecision(board.bundle, viewer, reload)
const actions = useProposalActions(board.bundle, reload)
const { reader, plan, notes, notesError } = decision
const { pricing, changes, renewDays, renewMessage } = actions
const { hasDraft, startFrom } = useRequestDraft()

/** A new request that starts from what the expired proposal already says. */
function askAgain(proposalId: string): void {
  const found = board.bundle.value.proposals.find((item) => item.id === proposalId)
  if (found) {
    const { id, worksite, location, expiresOn } = found
    startFrom({ id, worksite, location, expiredOn: expiresOn })
  }
  router.push({ name: 'proposal-new' })
}

watch(
  () => props.openId,
  (id) => {
    if (id) decision.openReader(id)
  },
  { immediate: true },
)

function closeReader(): void {
  decision.closeReader()
  if (props.openId) router.replace({ name: 'proposals' })
}

watch(
  () => props.openRequestId,
  (id) => {
    if (id) actions.openDetails(id)
  },
  { immediate: true },
)

function closeDetails(): void {
  actions.closeDetails()
  if (props.openRequestId) router.replace({ name: 'proposals' })
}

function selectSegment(value: string | number): void {
  const next = Object.values(PROPOSAL_SEGMENT).find((item) => item === value)
  if (next) board.showSegment(next)
}

function openProject(proposalId: string): void {
  const projectId = board.bundle.value.proposals.find((item) => item.id === proposalId)?.projectId
  if (projectId) router.push({ name: 'project', params: { projectId } })
}

const handlers: Record<ProposalActionKey, (id: string) => void> = {
  read: decision.openReader,
  decide: decision.openDecision,
  revise: actions.revise,
  renew: actions.openRenewal,
  askAgain,
  openProject,
  // A link: the card opens it by itself.
  contract: () => undefined,
  requestDetails: actions.openDetails,
  outOfScope: actions.outOfScope,
  prepare: actions.prepare,
  pester: actions.togglePester,
}

function handle(card: ProposalCardView, key: ProposalActionKey): void {
  handlers[key](card.id)
}

function readFromDecision(): void {
  const id = decision.decision.value?.id
  decision.closeDecision()
  if (id) decision.openReader(id)
}

function decide(): void {
  if (reader.value) decision.openDecision(reader.value.id)
}
</script>

<template>
  <Card>
    <CardContent class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <TypographyTitle size="sm">
          Propostas
          <span class="ml-1 body-sm font-normal text-faint">{{ inSegment.length || '' }}</span>
        </TypographyTitle>
        <div class="flex flex-wrap items-center gap-2">
          <Tabs :model-value="segment" @update:model-value="selectSegment">
            <TabsList aria-label="Filtrar propostas">
              <TabsTrigger v-for="item in segments" :key="item.key" :value="item.key">
                {{ item.label }} ({{ item.count }})
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Button v-if="!viewer.isTeam" as-child size="sm">
            <RouterLink :to="{ name: 'proposal-new' }">
              {{ hasDraft ? 'Continuar pedido de proposta' : 'Pedir nova proposta' }}
            </RouterLink>
          </Button>
        </div>
      </div>

      <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" @retry="reload">
        <ListFilters
          v-model:query="query"
          label="Buscar propostas"
          :placeholder="
            viewer.isTeam ? 'Buscar obra, número, local ou cliente' : 'Buscar obra, número ou local'
          "
          :options="filters"
          :result-text="resultText"
          @toggle="board.toggle"
          @clear="board.clear"
        />
        <TypographyText v-if="visible.length === 0" tone="muted" class="py-8 text-center">
          {{
            inSegment.length > 0
              ? 'Nenhuma proposta encontrada com essa busca e esses filtros.'
              : segment === PROPOSAL_SEGMENT.open
                ? 'Nenhuma proposta em aberto.'
                : 'Nenhuma proposta no histórico.'
          }}
        </TypographyText>
        <div v-else class="flex flex-col divide-y">
          <ProposalListCard
            v-for="card in visible"
            :key="card.id"
            :card="card"
            @action="handle(card, $event)"
          />
        </div>
      </AsyncBlock>
    </CardContent>
  </Card>

  <ProposalReaderDialog :reader="reader" @close="closeReader" @approve="decide" @adjust="decide" />
  <ProposalDecisionDialog
    v-model:plan="plan"
    v-model:notes="notes"
    :decision="decision.decision.value"
    :notes-error="notesError"
    :error="decision.errorMessage.value"
    :pending="decision.isPending.value"
    @close="decision.closeDecision"
    @approve="decision.confirmApproval"
    @adjust="decision.confirmAdjustments"
    @read="readFromDecision"
  />
  <RequestDetailsDialog
    :details="actions.details.value"
    :can-answer="viewer.isTeam"
    @close="closeDetails"
    @prepare="actions.prepare"
    @out-of-scope="actions.outOfScope"
  />
  <PricingDialog
    v-model:area-m2="pricing.areaM2.value"
    v-model:validity-days="pricing.validityDays.value"
    v-model:lite="pricing.lite.value"
    v-model:full="pricing.full.value"
    v-model:ultra="pricing.ultra.value"
    v-model:default-plan="pricing.defaultPlan.value"
    v-model:changes="changes"
    :open="actions.isPricing.value"
    :title="actions.pricingTitle.value"
    description="O cliente recebe os três planos com os valores abaixo e escolhe um."
    :confirm-label="actions.isRevision.value ? 'Enviar revisão' : 'Enviar ao cliente'"
    :errors="pricing.errors.value"
    :pending="actions.isSending.value"
    :error="actions.pricingError.value"
    :ask-changes="actions.isRevision.value"
    :changes-error="actions.changesError.value"
    @update:open="actions.closePricing"
    @confirm="actions.submitPricing"
  />
  <ReasonDialog
    :open="actions.scopeId.value !== null"
    title="Fora do escopo"
    description="O pedido sai das suas pendências e o cliente recebe a resposta abaixo, no sininho e por e-mail."
    label="Resposta ao cliente"
    confirm-label="Enviar resposta"
    :initial-text="actions.scopeReply.value"
    :pending="actions.isDeclining.value"
    :error="actions.scopeError.value"
    @update:open="actions.closeOutOfScope"
    @confirm="actions.submitOutOfScope"
  />
  <ProposalRenewDialog
    v-model:days="renewDays"
    v-model:message="renewMessage"
    :open="actions.renewal.value !== null"
    :worksite="actions.renewal.value?.worksite ?? ''"
    :pending="actions.isRenewing.value"
    :error="actions.renewError.value"
    @close="actions.closeRenewal"
    @confirm="actions.submitRenewal"
  />
</template>
