export interface ChargeRequest {
  readonly id: string;
  readonly valueCents: number;
  readonly dueOn: string;
}

/** What a payment provider hands back for a charge; every field is empty when payment happens outside the system. */
export interface ChargeDetails {
  readonly pix: string | null;
  readonly boleto: string | null;
  readonly providerRef: string | null;
}

/**
 * The payment port (spec RN-CTR-11). `manual` is the pilot's production mode:
 * the charge is made outside the system and Limeira confirms the payment in
 * the portal. `simulated` fills the fields with fake values for development
 * and tests (the server refuses to start in production with it). A real
 * `provider` adapter, with signed inbound webhooks, waits for decision D-05.
 */
export abstract class PaymentGateway {
  abstract issue(charge: ChargeRequest): ChargeDetails;
}
