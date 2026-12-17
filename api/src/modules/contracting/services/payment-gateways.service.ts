import { Injectable } from '@nestjs/common';
import {
  ChargeDetails,
  ChargeRequest,
  PaymentGateway,
} from './payment-gateway';

/** Payment happens outside the system: nothing to issue. */
@Injectable()
export class ManualPaymentGateway extends PaymentGateway {
  issue(): ChargeDetails {
    return { pix: null, boleto: null, providerRef: null };
  }
}

/** Fake, deterministic payment data for development and tests. */
@Injectable()
export class SimulatedPaymentGateway extends PaymentGateway {
  issue(charge: ChargeRequest): ChargeDetails {
    return {
      pix: `00020126-SIMULATED-${charge.id}`,
      boleto: `00000.00000 00000.000000 00000.000000 0 ${charge.dueOn.replaceAll('-', '')}`,
      providerRef: `sim-${charge.id}`,
    };
  }
}
