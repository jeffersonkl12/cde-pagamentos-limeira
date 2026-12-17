import type { ContractingStage, Turn } from './contracting';
import {
  ContractingFacts,
  contractingStage,
  contractingTurn,
} from './contracting';

const base: ContractingFacts = {
  cancelled: false,
  projectStarted: false,
  contractSent: false,
  contractSigned: false,
  firstInstallmentPaid: false,
  changeRequested: false,
  signatoryInvalid: false,
  signatureDueOn: null,
  paymentDueOn: null,
  today: '2026-12-16',
};

describe('contracting stage and turn (spec 6.2, RN-CTR-01)', () => {
  const cases: [Partial<ContractingFacts>, ContractingStage, Turn | null][] = [
    [{}, 'contract', 'limeira'],
    [
      { contractSent: true, signatureDueOn: '2026-12-18' },
      'signature',
      'client',
    ],
    [
      { contractSent: true, contractSigned: true, paymentDueOn: '2026-12-18' },
      'payment',
      'client',
    ],
    [
      { contractSent: true, contractSigned: true, firstInstallmentPaid: true },
      'start',
      'limeira',
    ],
    [{ projectStarted: true }, 'started', null],
    [{ contractSent: true, cancelled: true }, 'cancelled', null],
  ];

  it.each(cases)('%j -> %s', (facts, stage, turn) => {
    const full = { ...base, ...facts };

    expect(contractingStage(full)).toBe(stage);
    expect(contractingTurn(contractingStage(full), full)).toBe(turn);
  });

  it('passes the turn to Limeira when the signature is overdue, a change is pending or a signatory is invalid', () => {
    const signing = {
      ...base,
      contractSent: true,
      signatureDueOn: '2026-12-15',
    };

    expect(contractingTurn('signature', signing)).toBe('limeira');
    expect(
      contractingTurn('signature', {
        ...signing,
        signatureDueOn: '2026-12-16',
        changeRequested: true,
      }),
    ).toBe('limeira');
    expect(
      contractingTurn('signature', {
        ...signing,
        signatureDueOn: '2026-12-16',
        signatoryInvalid: true,
      }),
    ).toBe('limeira');
    expect(
      contractingTurn('signature', {
        ...signing,
        signatureDueOn: '2026-12-16',
      }),
    ).toBe('client');
  });

  it('passes the turn to Limeira when the payment is overdue', () => {
    const paying = {
      ...base,
      contractSent: true,
      contractSigned: true,
      paymentDueOn: '2026-12-15',
    };

    expect(contractingTurn('payment', paying)).toBe('limeira');
  });

  it('a cancelled or started contracting wins over everything else', () => {
    expect(
      contractingStage({ ...base, cancelled: true, projectStarted: true }),
    ).toBe('cancelled');
  });
});
