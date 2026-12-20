<script setup lang="ts">
import AsyncBlock from '@components/common/AsyncBlock.component.vue'
import ConfirmDialog from '@components/common/ConfirmDialog.component.vue'
import PageHeader from '@components/common/PageHeader.component.vue'
import ReasonDialog from '@components/common/ReasonDialog.component.vue'
import StatusBadge from '@components/common/StatusBadge.component.vue'
import ContractPanel from '@components/proposal/ContractPanel.component.vue'
import PricingDialog from '@components/proposal/PricingDialog.component.vue'
import ProposalDecisionPanel from '@components/proposal/ProposalDecisionPanel.component.vue'
import ProposalSteps from '@components/proposal/ProposalSteps.component.vue'
import TeamProposalPanel from '@components/proposal/TeamProposalPanel.component.vue'
import { useDownload } from '@composables/download.composable'
import { useProposalDetail } from '@composables/proposal.composable'
import { useProposalTeam } from '@composables/proposal-team.composable'
import { PROPOSAL_STATUS_VIEW, PROPOSAL_STATUS_VIEW_TEAM } from '@constants/status.constants'
import { formatCents } from '@utils/format.utils'
import { ref, toRef } from 'vue'

const props = defineProps<{ proposalId: string }>()
const { download } = useDownload()
const {
  proposal,
  contract,
  plan,
  stepIndex,
  turnText,
  isCancelled,
  isTeam,
  canSeeValues,
  canDecide,
  canSign,
  canRequestChange,
  isFirstLoad,
  errorMessage,
  reload,
  approve,
  adjust,
  sign,
  requestChange,
} = useProposalDetail(toRef(props, 'proposalId'))

const team = useProposalTeam(toRef(props, 'proposalId'), proposal, reload)
const isApproving = ref(false)
const isAdjusting = ref(false)
const isSigning = ref(false)
const isChanging = ref(false)

async function confirmApproval(notes: string): Promise<void> {
  if (await approve.run(notes)) isApproving.value = false
}
async function confirmAdjustments(notes: string): Promise<void> {
  if (await adjust.run(notes)) isAdjusting.value = false
}
async function confirmSignature(): Promise<void> {
  if (await sign.run()) isSigning.value = false
}
async function confirmChange(text: string): Promise<void> {
  if (await requestChange.run(text)) isChanging.value = false
}
</script>

<template>
  <AsyncBlock :is-loading="isFirstLoad" :error="errorMessage" :skeletons="3" @retry="reload">
    <template v-if="proposal">
      <PageHeader
        :title="proposal.worksite"
        :subtitle="`Proposta ${proposal.id} · versão ${proposal.revision}`"
        back-to="/propostas"
        back-label="Todas as propostas"
      >
        <StatusBadge
          :view="
            (isTeam ? PROPOSAL_STATUS_VIEW_TEAM : PROPOSAL_STATUS_VIEW)[proposal.effectiveStatus]
          "
        />
      </PageHeader>

      <ProposalSteps :current-index="stepIndex" :turn-text="turnText" :cancelled="isCancelled" />

      <div class="flex max-w-4xl flex-col gap-4">
        <ProposalDecisionPanel
          v-model:plan="plan"
          :proposal="proposal"
          :can-decide="canDecide && !isTeam"
          :show-values="canSeeValues"
          :decider-hint="
            isTeam
              ? 'Quem decide é o Master da empresa cliente.'
              : 'Só o Master da empresa aprova a proposta. Combine com ele a decisão.'
          "
          @approve="isApproving = true"
          @adjust="isAdjusting = true"
          @download="download(`Proposta_${proposal.id}.pdf`)"
        />
        <TeamProposalPanel
          v-if="isTeam"
          :status="proposal.effectiveStatus"
          :stage="contract?.stage ?? null"
          :has-change-request="Boolean(contract?.changeRequest)"
          :pending="team.isBusy.value"
          @revise="team.openRevision"
          @renew="team.renew.run()"
          @send-contract="team.send.run()"
          @start-project="team.start.run()"
          @cancel="team.isCancelling.value = true"
        />
        <ContractPanel
          v-if="contract"
          :contract="contract"
          :can-sign="canSign"
          :can-request-change="canRequestChange"
          :project-id="proposal.projectId"
          :show-values="canSeeValues"
          @sign="isSigning = true"
          @request-change="isChanging = true"
          @download="download(contract.fileName)"
        />
      </div>
    </template>

    <PricingDialog
      v-model:open="team.isRevising.value"
      v-model:area-m2="team.pricing.areaM2.value"
      v-model:validity-days="team.pricing.validityDays.value"
      v-model:lite="team.pricing.lite.value"
      v-model:full="team.pricing.full.value"
      v-model:ultra="team.pricing.ultra.value"
      v-model:default-plan="team.pricing.defaultPlan.value"
      title="Nova versão da proposta"
      description="Ajuste área, preços ou validade conforme o pedido do cliente."
      confirm-label="Enviar nova versão"
      :errors="team.pricing.errors.value"
      :pending="team.revise.isPending.value"
      :error="team.revise.errorMessage.value"
      @confirm="team.submitRevision"
    />
    <ConfirmDialog
      v-model:open="team.isCancelling.value"
      title="Cancelar a contratação?"
      description="O contrato deixa de valer e o cliente é avisado. Não dá para desfazer."
      confirm-label="Cancelar contratação"
      destructive
      :pending="team.cancel.isPending.value"
      :error="team.cancel.errorMessage.value"
      @confirm="team.cancel.run()"
    />
    <ReasonDialog
      v-model:open="isApproving"
      :title="`Aprovar a proposta com o plano ${plan}?`"
      :description="
        proposal && canSeeValues
          ? `Valor total: ${formatCents(proposal.pricePerM2Cents[plan] * proposal.areaM2)}. Depois da aprovação a Limeira prepara o contrato.`
          : 'Depois da aprovação a Limeira prepara o contrato.'
      "
      label="Quer deixar alguma observação? (opcional)"
      confirm-label="Sim, aprovar proposta"
      :required="false"
      :pending="approve.isPending.value"
      :error="approve.errorMessage.value"
      @confirm="confirmApproval"
    />
    <ReasonDialog
      v-model:open="isAdjusting"
      title="Pedir ajustes na proposta"
      description="A Limeira envia uma nova versão em até 3 dias úteis."
      label="O que precisa mudar?"
      confirm-label="Enviar pedido"
      :pending="adjust.isPending.value"
      :error="adjust.errorMessage.value"
      @confirm="confirmAdjustments"
    />
    <ConfirmDialog
      v-model:open="isSigning"
      title="Assinar o contrato?"
      description="A assinatura tem validade jurídica. Nesta demonstração a assinatura eletrônica é simulada."
      confirm-label="Assinar contrato"
      :pending="sign.isPending.value"
      :error="sign.errorMessage.value"
      @confirm="confirmSignature"
    />
    <ReasonDialog
      v-model:open="isChanging"
      title="Pedir alteração no contrato"
      description="A Limeira ajusta o contrato e envia de novo para assinatura."
      label="O que precisa mudar?"
      confirm-label="Enviar pedido"
      :pending="requestChange.isPending.value"
      :error="requestChange.errorMessage.value"
      @confirm="confirmChange"
    />
  </AsyncBlock>
</template>
