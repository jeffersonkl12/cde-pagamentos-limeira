import {
  Global,
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AllExceptionsFilter } from './errors/all-exceptions.filter';
import { CsrfMiddleware } from './http/csrf.middleware';
import { RequestContextMiddleware } from './http/request-context.middleware';
import { RequestContext } from './http/request-context.service';
import { createValidationPipe } from './http/validation.pipe';
import { PolicyCoverage } from './security/policy-coverage.service';

@Global()
@Module({
  imports: [DiscoveryModule],
  providers: [
    RequestContext,
    PolicyCoverage,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_PIPE, useFactory: createValidationPipe },
  ],
  exports: [RequestContext, PolicyCoverage],
})
export class CommonModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Order matters: the request id must exist before the CSRF check can fail.
    consumer
      .apply(RequestContextMiddleware, CsrfMiddleware)
      .forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
