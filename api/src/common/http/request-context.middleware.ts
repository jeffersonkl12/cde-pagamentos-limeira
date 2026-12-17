import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { RequestContext, RequestContextStore } from './request-context.service';

const REQUEST_ID_HEADER = 'x-request-id';
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;
const NS_PER_MS = 1_000_000;

/**
 * Gives every request an id (accepted from `X-Request-Id` when well formed),
 * echoes it in the response, and writes one structured access-log line per
 * request. The query string is never logged: it may carry tokens (spec SEG-17).
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  private readonly logger = new Logger('Http');

  constructor(private readonly context: RequestContext) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const supplied = req.header(REQUEST_ID_HEADER);
    const requestId =
      supplied !== undefined && REQUEST_ID_PATTERN.test(supplied)
        ? supplied
        : randomUUID();
    res.setHeader('X-Request-Id', requestId);

    const startedAt = process.hrtime.bigint();
    const store: RequestContextStore = { requestId, ip: req.ip ?? 'unknown' };

    res.on('finish', () => {
      this.logger.log({
        event: 'http_request',
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Number(process.hrtime.bigint() - startedAt) / NS_PER_MS,
        userId: store.userId,
      });
    });

    this.context.run(store, next);
  }
}
