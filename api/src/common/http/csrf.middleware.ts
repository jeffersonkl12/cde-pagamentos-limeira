import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { AppConfig } from '@config';
import { DomainError } from '../errors/domain-error';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_HEADER = 'x-cde';
const CSRF_HEADER_VALUE = '1';
/** Provider callbacks are authenticated by HMAC, not by a browser session. */
const WEBHOOK_PREFIX = '/api/v1/webhooks/';

function originOf(url: string | undefined): string | undefined {
  if (url === undefined) {
    return undefined;
  }
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/**
 * CSRF defence for every write (spec SEG-04): the custom `X-CDE: 1` header
 * (which a cross-site form cannot set) and an `Origin` or `Referer` that
 * matches the public origin.
 */
@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  constructor(private readonly config: AppConfig) {}

  use(req: Request, _res: Response, next: NextFunction): void {
    if (SAFE_METHODS.has(req.method) || req.path.startsWith(WEBHOOK_PREFIX)) {
      next();
      return;
    }
    const origin =
      originOf(req.header('origin')) ?? originOf(req.header('referer'));
    const headerOk = req.header(CSRF_HEADER) === CSRF_HEADER_VALUE;
    if (!headerOk || origin !== this.config.publicOrigin) {
      throw new DomainError('csrf_rejected', { rule: 'SEG-04' });
    }
    next();
  }
}
