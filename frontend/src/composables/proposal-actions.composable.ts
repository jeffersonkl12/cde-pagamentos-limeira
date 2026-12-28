import { useAction } from '@composables/action.composable'
import { usePricingForm } from '@composables/pricing-form.composable'
import {
  DEFAULT_RENEWAL_DAYS,
  OUT_OF_SCOPE_MIN_LENGTH,
  outOfScopeReply,
} from '@constants/proposal.constants'
import { buildRequestDetails } from '@services/proposal-card.service'
import {
  declineRequest,
  issueProposal,
  renewProposal,
  reviseProposal,
  setDoNotPester,
  suggestedArea,
} from '@services/proposal-view.service'
import { readAnswers, requestName } from '@services/request-answers.service'
import type { ProposalBundle, ProposalPricing } from '@typings/proposal-view.types'
import { formatDate } from '@utils/date.utils'
import { computed, type Ref, ref } from 'vue'
import { toast } from 'vue-sonner'

/** What a pricing dialog is for: a first proposal of a request, or a new version of a proposal. */
type PricingTarget = { kind: 'issue'; requestId: string } | { kind: 'revise'; proposalId: string }

/** What the lists offer beyond reading and deciding, mostly Limeira's side. */
export function useProposalActions(bundle: Ref<ProposalBundle>, reload: () => Promise<void>) {
  const pricing = usePricingForm()
  const target = ref<PricingTarget | null>(null)
  const changes = ref('')
  const changesError = ref('')
  const detailsId = ref<string | null>(null)
  const scopeId = ref<string | null>(null)
  const renewId = ref<string | null>(null)
  const renewDays = ref<number>(DEFAULT_RENEWAL_DAYS)
  const renewMessage = ref('')
  const scopeError = ref('')

  const request = (id: string | null) => bundle.value.requests.find((item) => item.id === id)
  const proposal = (id: string | null) => bundle.value.proposals.find((item) => item.id === id)

  const pricingTitle = computed(() => {
    const current = target.value
    if (!current) return ''
    if (current.kind === 'revise') {
      return `Preparar revisão: ${proposal(current.proposalId)?.worksite ?? ''}`
    }
    const answers = readAnswers(request(current.requestId)?.answers ?? {})
    return `Preparar proposta: ${requestName(answers)}`
  })

  function prepare(requestId: string): void {
    const found = request(requestId)
    if (!found) return
    const areaM2 = suggestedArea(found)
    pricing.load(areaM2 ? { areaM2 } : {})
    send.clearError()
    detailsId.value = null
    target.value = { kind: 'issue', requestId }
  }

  function revise(proposalId: string): void {
    const found = proposal(proposalId)
    if (!found) return
    pricing.load({
      areaM2: found.areaM2,
      validityDays: found.validityDays,
      defaultPlan: found.defaultPlan,
      lite: found.pricePerM2Cents.lite / 100,
      full: found.pricePerM2Cents.full / 100,
      ultra: found.pricePerM2Cents.ultra / 100,
    })
    changes.value = ''
    changesError.value = ''
    send.clearError()
    target.value = { kind: 'revise', proposalId }
  }

  const send = useAction(
    async (current: PricingTarget, input: ProposalPricing) => {
      const found = current.kind === 'issue' ? request(current.requestId) : undefined
      if (current.kind === 'revise') {
        await reviseProposal(current.proposalId, input, changes.value.trim())
      } else if (found) {
        await issueProposal(found, input)
      }
      target.value = null
      toast.success(
        current.kind === 'revise' ? 'Revisão enviada ao cliente.' : 'Proposta enviada ao cliente.',
      )
      await reload()
    },
    { toastError: false },
  )

  async function submitPricing(): Promise<void> {
    const current = target.value
    const input = await pricing.read()
    if (!current || !input) return
    changesError.value =
      current.kind === 'revise' && !changes.value.trim() ? 'Diga o que mudou nesta versão.' : ''
    if (!changesError.value) await send.run(current, input)
  }

  const decline = useAction(
    async (id: string, message: string) => {
      await declineRequest(id, message)
      scopeId.value = null
      toast.success(`Resposta enviada. O pedido ${id} saiu das pendências.`)
      await reload()
    },
    { toastError: false },
  )

  function outOfScope(requestId: string): void {
    scopeError.value = ''
    decline.clearError()
    detailsId.value = null
    scopeId.value = requestId
  }

  async function submitOutOfScope(message: string): Promise<void> {
    scopeError.value =
      message.length < OUT_OF_SCOPE_MIN_LENGTH ? 'Escreva a resposta ao cliente.' : ''
    if (scopeId.value && !scopeError.value) await decline.run(scopeId.value, message)
  }

  const renew = useAction(
    async (id: string) => {
      const renewed = await renewProposal(id, renewDays.value, renewMessage.value.trim())
      renewId.value = null
      toast.success(
        `Validade renovada até ${formatDate(renewed.expiresOn)}. O cliente recebe o aviso no sininho.`,
      )
      await reload()
    },
    { toastError: false },
  )

  function openRenewal(proposalId: string): void {
    renewDays.value = DEFAULT_RENEWAL_DAYS
    renewMessage.value = ''
    renew.clearError()
    renewId.value = proposalId
  }

  async function submitRenewal(): Promise<void> {
    if (renewId.value) await renew.run(renewId.value)
  }

  const pester = useAction(async (id: string) => {
    const found = proposal(id)
    if (!found) return
    const active = found.doNotPester === null
    await setDoNotPester(id, active)
    toast.success(
      active
        ? `Não importunar: a proposta ${found.worksite} não gera mais alertas. Ela continua disponível ao cliente e apenas vence em ${formatDate(found.expiresOn)}.`
        : `A proposta ${found.worksite} volta a gerar alertas.`,
    )
    await reload()
  })

  return {
    pricing,
    pricingTitle,
    isPricing: computed(() => target.value !== null),
    isRevision: computed(() => target.value?.kind === 'revise'),
    changes,
    changesError,
    pricingError: send.errorMessage,
    isSending: send.isPending,
    prepare,
    revise,
    submitPricing,
    closePricing: () => {
      target.value = null
    },

    details: computed(() =>
      detailsId.value === null ? null : buildRequestDetails(bundle.value, detailsId.value),
    ),
    openDetails: (id: string) => {
      detailsId.value = id
    },
    closeDetails: () => {
      detailsId.value = null
    },

    scopeId,
    scopeReply: computed(() => {
      const answers = readAnswers(request(scopeId.value)?.answers ?? {})
      return outOfScopeReply(
        answers.name || answers.kind ? requestName(answers) : 'o seu empreendimento',
      )
    }),
    scopeError: computed(() => scopeError.value || decline.errorMessage.value),
    isDeclining: decline.isPending,
    outOfScope,
    submitOutOfScope,
    closeOutOfScope: () => {
      scopeId.value = null
    },

    renewal: computed(() => proposal(renewId.value) ?? null),
    renewDays,
    renewMessage,
    renewError: renew.errorMessage,
    isRenewing: renew.isPending,
    openRenewal,
    submitRenewal,
    closeRenewal: () => {
      renewId.value = null
    },

    togglePester: (id: string) => pester.run(id),
  }
}
