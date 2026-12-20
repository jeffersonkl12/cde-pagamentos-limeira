import type {
  Contract,
  Installment,
  Proposal,
  ProposalRequest,
  Signatory,
} from '@typings/proposal.types'
import { addDays } from '@utils/date.utils'
import { day } from './clock.mock'
import { CLIENT_ANA, CLIENT_LAGOA } from './people.mock'

const PRICE = { Lite: 15000, Full: 26000, Ultra: 48000 }

function proposal(
  base: Partial<Proposal> &
    Pick<Proposal, 'id' | 'clientId' | 'worksite' | 'location' | 'areaM2' | 'issuedOn'>,
): Proposal {
  const validityDays = base.validityDays ?? 15
  return {
    requestId: null,
    validityDays,
    expiresOn: addDays(base.issuedOn, validityDays),
    defaultPlan: 'Full',
    pricePerM2Cents: PRICE,
    revision: 'R01',
    status: 'open',
    effectiveStatus: 'open',
    plan: null,
    valueCents: null,
    approvedAt: null,
    approvalNotes: '',
    adjustments: null,
    newVersionDueOn: null,
    doNotPester: false,
    contractingCancelled: false,
    projectId: null,
    ...base,
  }
}

export const proposals: Proposal[] = [
  proposal({
    id: 'PROP-2026-031',
    clientId: CLIENT_ANA,
    worksite: 'Residencial Vista Alegre',
    location: 'Barra da Tijuca, RJ',
    areaM2: 1850,
    issuedOn: day(-11),
  }),
  proposal({
    id: 'PROP-2026-029',
    clientId: CLIENT_ANA,
    worksite: 'Residencial Parque Leblon',
    location: 'Leblon, RJ',
    areaM2: 1200,
    issuedOn: day(-15),
    revision: 'R01',
    status: 'revision',
    effectiveStatus: 'revision',
    adjustments: {
      notes: 'Incluir o projeto de prevenção e combate a incêndio no escopo.',
      requestedAt: day(-1),
      requestedBy: 'Ana Costa',
    },
    newVersionDueOn: day(4),
  }),
  proposal({
    id: 'PROP-2026-019',
    clientId: CLIENT_ANA,
    worksite: 'Edifício Corporativo Alvorada',
    location: 'Botafogo, RJ',
    areaM2: 1400,
    issuedOn: day(-160),
    status: 'approved',
    effectiveStatus: 'approved',
    plan: 'Full',
    valueCents: 36400000,
    approvedAt: day(-150),
    projectId: '2612',
  }),
  proposal({
    id: 'PROP-2026-022',
    clientId: CLIENT_ANA,
    worksite: 'Residencial Jardim Oceânico',
    location: 'Barra da Tijuca, RJ',
    areaM2: 2200,
    issuedOn: day(-85),
    status: 'approved',
    effectiveStatus: 'approved',
    plan: 'Full',
    valueCents: 57200000,
    approvedAt: day(-75),
    projectId: '2615',
  }),
  proposal({
    id: 'PROP-2026-008',
    clientId: CLIENT_ANA,
    worksite: 'Galpão Logístico Santa Cruz',
    location: 'Santa Cruz, RJ',
    areaM2: 2400,
    issuedOn: day(-257),
    defaultPlan: 'Lite',
    effectiveStatus: 'expired',
  }),
  proposal({
    id: 'PROP-2026-027',
    clientId: CLIENT_LAGOA,
    worksite: 'Centro Comercial Recreio',
    location: 'Recreio dos Bandeirantes, RJ',
    areaM2: 980,
    issuedOn: day(-16),
    status: 'revision',
    effectiveStatus: 'revision',
    newVersionDueOn: day(2),
    adjustments: {
      notes: 'Rever o valor do plano Full considerando o mezanino.',
      requestedAt: day(-3),
      requestedBy: 'Marcelo Duarte',
    },
  }),
  proposal({
    id: 'PROP-2026-030',
    clientId: CLIENT_LAGOA,
    worksite: 'Residencial Jardim Botânico',
    location: 'Jardim Botânico, RJ',
    areaM2: 2100,
    issuedOn: day(-17),
    status: 'approved',
    effectiveStatus: 'approved',
    plan: 'Full',
    valueCents: 54600000,
    approvedAt: day(-8),
  }),
  proposal({
    id: 'PROP-2026-024',
    clientId: CLIENT_LAGOA,
    worksite: 'Residencial Mirante da Lagoa',
    location: 'Lagoa, RJ',
    areaM2: 1650,
    issuedOn: day(-30),
    status: 'approved',
    effectiveStatus: 'approved',
    plan: 'Full',
    valueCents: 41800000,
    approvedAt: day(-22),
    projectId: '2620',
  }),
]

export const requests: ProposalRequest[] = [
  {
    id: 'PED-2026-007',
    clientId: CLIENT_LAGOA,
    clientName: 'Lagoa Incorporadora',
    createdAt: day(-1),
    createdBy: 'Marcelo Duarte',
    disciplines: ['ARQ', 'EST', 'ELE'],
    proposalId: null,
    outOfScope: null,
    responseDueOn: day(1),
    answers: {
      name: 'Galpão Duque de Caxias',
      kind: 'Galpão',
      parking: 'Descoberto',
      floors: 2,
      standard: 'Médio',
      items: ['Mezanino de escritórios', 'Docas', 'Refeitório e vestiários'],
      installations: ['Energia solar', 'Reuso de água da chuva'],
      landOwnership: 'own',
      address: 'Rodovia Washington Luiz, 3200, Jardim Primavera, Duque de Caxias, RJ',
      landAreaM2: 14000,
      existingBuilding: 'yes',
      demolition: 'Demolir',
      timing: 'Nos próximos 3 meses',
      notes: 'Já temos o estudo de implantação.',
      files: ['estudo-implantacao.pdf'],
    },
  },
]

const SHARES = [
  { percentage: 40, milestone: 'Assinatura do contrato' },
  { percentage: 30, milestone: 'Aprovação do projeto básico' },
  { percentage: 30, milestone: 'Aprovação do projeto executivo' },
]

function installments(valueCents: number, paid: number, charged = 0): Installment[] {
  return SHARES.map((share, index) => {
    const n = index + 1
    const isPaid = n <= paid
    const isCharged = !isPaid && n <= paid + charged
    return {
      n,
      percentage: share.percentage,
      valueCents: Math.round((valueCents * share.percentage) / 100),
      milestone: share.milestone,
      status: isPaid ? 'paid' : isCharged ? 'charged' : 'planned',
      releasedAt: isPaid ? day(-105 + n * 30) : isCharged ? day(-2) : null,
      dueOn: isPaid ? day(-102 + n * 30) : isCharged ? day(1) : null,
      paidAt: isPaid ? day(-100 + n * 30) : null,
      method: isPaid ? 'pix' : null,
      charge:
        isPaid || isCharged
          ? {
              id: `COB-${n}`,
              pix: `00020126580014BR.GOV.BCB.PIX0136limeira-${n}-0001520400005303986540${n}5802BR5918LIMEIRA ENGENHARIA6014RIO DE JANEIRO6304A1F3`,
              boleto: `34191.79001 01043.5${n}791 91020.150008 1 ${String(n).padStart(10, '0')}`,
            }
          : null,
      receipts: [],
    }
  })
}

function signatories(clientName: string, clientEmail: string, clientSigned: boolean): Signatory[] {
  return [
    {
      id: 'sg-1',
      name: clientName,
      email: clientEmail,
      side: 'client',
      signedAt: clientSigned ? day(-8) : null,
      valid: true,
    },
    {
      id: 'sg-2',
      name: 'Eng. Pedro Leonardo',
      email: 'pedro.leonardo@limeira.eng.br',
      side: 'limeira',
      signedAt: day(-8),
      valid: true,
    },
  ]
}

function startedContract(
  proposalId: string,
  valueCents: number,
  paid: number,
  charged = 0,
): Contract {
  return {
    proposalId,
    valueCents,
    stage: 'started',
    turn: 'limeira',
    sendDueOn: null,
    sentAt: day(-60),
    signatureDueOn: null,
    signedAt: day(-58),
    changeRequest: null,
    currentVersion: 1,
    fileName: `Contrato_${proposalId}.pdf`,
    signatories: signatories('Ana Costa', 'ana.costa@exemplo.com.br', true),
    installments: installments(valueCents, paid, charged),
  }
}

export const contracts: Record<string, Contract> = {
  'PROP-2026-019': startedContract('PROP-2026-019', 36400000, 2),
  'PROP-2026-022': startedContract('PROP-2026-022', 57200000, 1, 1),
  'PROP-2026-024': {
    ...startedContract('PROP-2026-024', 41800000, 1),
    signatories: signatories('Marcelo Duarte', 'marcelo.duarte@lagoaincorp.com.br', true),
  },
  'PROP-2026-030': {
    proposalId: 'PROP-2026-030',
    valueCents: 54600000,
    stage: 'signature',
    turn: 'client',
    sendDueOn: null,
    sentAt: day(-7),
    signatureDueOn: day(2),
    signedAt: null,
    changeRequest: null,
    currentVersion: 1,
    fileName: 'Contrato_PROP-2026-030_Residencial-Jardim-Botanico.pdf',
    signatories: [
      {
        id: 'sg-3',
        name: 'Marcelo Duarte',
        email: 'marcelo.duarte@lagoaincorp.com.br',
        side: 'client',
        signedAt: null,
        valid: true,
      },
      {
        id: 'sg-4',
        name: 'Eng. Pedro Leonardo',
        email: 'pedro.leonardo@limeira.eng.br',
        side: 'limeira',
        signedAt: day(-7),
        valid: true,
      },
    ],
    installments: installments(54600000, 0),
  },
}
