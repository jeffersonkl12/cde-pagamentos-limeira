import { Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import type { WebhookSettings } from '@config';

const REQUEST_TIMEOUT_MS = 10_000;

/** `sha256=<hex>`: the signature of a webhook body (spec 9.3, SEG-10). */
export function signBody(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

/** Posts a body to n8n with the shared secret and the HMAC of the body. */
@Injectable()
export class WebhookSender {
  /** Rejects with the status only: the response body is never kept or logged. */
  async post(settings: WebhookSettings, body: string): Promise<void> {
    const response = await fetch(settings.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CDE-Segredo': settings.secret,
        'X-CDE-Assinatura': signBody(body, settings.secret),
      },
      body,
      // A redirect would carry the shared secret header to whatever address answers.
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`The webhook answered ${response.status}`);
    }
  }
}
