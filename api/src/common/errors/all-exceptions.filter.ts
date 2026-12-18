import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { DomainError, DomainErrorOptions, JsonValue } from './domain-error';
import { ERROR_CATALOG, ErrorCode } from './error-catalog';

export interface ErrorBody {
  readonly error: {
    readonly code: ErrorCode;
    readonly rule?: string;
    readonly message: string;
    readonly details?: { readonly [key: string]: JsonValue };
  };
}

interface HttpLikeError {
  readonly status: number;
  readonly type?: string;
}

function isHttpLikeError(error: unknown): error is HttpLikeError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number'
  );
}

const CODE_BY_STATUS: ReadonlyMap<number, ErrorCode> = new Map<
  number,
  ErrorCode
>([
  [400, 'malformed_request'],
  [401, 'unauthenticated'],
  [403, 'forbidden'],
  [404, 'not_found'],
  [413, 'payload_too_large'],
  [429, 'rate_limited'],
]);

function codeForStatus(status: number): ErrorCode {
  return CODE_BY_STATUS.get(status) ?? 'internal_error';
}

function bodyFor(code: ErrorCode, options: DomainErrorOptions = {}): ErrorBody {
  return {
    error: {
      code,
      ...(options.rule !== undefined && { rule: options.rule }),
      message: options.message ?? ERROR_CATALOG[code].message,
      ...(options.details !== undefined && { details: options.details }),
    },
  };
}

/**
 * Turns every failure into the single error shape of spec 8.2. Stack traces,
 * SQL and file paths never reach the client; unexpected errors are logged with
 * their request id instead.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();
    const { status, body } = this.translate(exception);

    if (status >= ERROR_CATALOG.internal_error.status) {
      this.logger.error({
        event: 'unhandled_error',
        requestId: response.getHeader('X-Request-Id'),
        method: request.method,
        path: request.path,
        error:
          exception instanceof Error
            ? {
                name: exception.name,
                message: exception.message,
                stack: exception.stack,
              }
            : 'non-error value thrown',
      });
    }
    if (response.headersSent) {
      // A JSON body cannot follow a started response (a failed download stream, for
      // example). Closing the socket abruptly is what tells the client it is truncated.
      response.destroy();
      return;
    }
    response.status(status).json(body);
  }

  private translate(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof DomainError) {
      return {
        status: exception.status,
        body: bodyFor(exception.code, {
          rule: exception.rule,
          details: exception.details,
          message: exception.message,
        }),
      };
    }
    if (exception instanceof HttpException) {
      const code = codeForStatus(exception.getStatus());
      return { status: ERROR_CATALOG[code].status, body: bodyFor(code) };
    }
    // Errors raised by the body parser (invalid JSON, body too large) carry an HTTP status.
    if (isHttpLikeError(exception)) {
      const code = codeForStatus(exception.status);
      return { status: ERROR_CATALOG[code].status, body: bodyFor(code) };
    }
    return {
      status: ERROR_CATALOG.internal_error.status,
      body: bodyFor('internal_error'),
    };
  }
}
