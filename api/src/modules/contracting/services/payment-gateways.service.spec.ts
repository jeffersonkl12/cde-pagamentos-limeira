import {
  ManualPaymentGateway,
  SimulatedPaymentGateway,
} from './payment-gateways.service';

const CHARGE = { id: 'COB-2027-0001', valueCents: 10000, dueOn: '2027-03-10' };

describe('payment gateways (RN-CTR-11)', () => {
  it('leaves everything empty when payment happens outside the system', () => {
    expect(new ManualPaymentGateway().issue()).toEqual({
      pix: null,
      boleto: null,
      providerRef: null,
    });
  });

  it('makes up deterministic payment data in simulated mode', () => {
    const gateway = new SimulatedPaymentGateway();

    const first = gateway.issue(CHARGE);

    expect(first.providerRef).toBe('sim-COB-2027-0001');
    expect(first.pix).toContain('COB-2027-0001');
    expect(first.boleto).toContain('20270310');
    expect(gateway.issue(CHARGE)).toEqual(first);
  });
});
