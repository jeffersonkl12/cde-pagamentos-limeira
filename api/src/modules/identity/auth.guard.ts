import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  DomainError,
  ALLOW_SETUP_ONLY_KEY,
  IS_PUBLIC_KEY,
  POLICY_KEY,
  RequestContext,
  readSessionCookie,
  setRequestActor,
} from '@common';
import { Action, can } from '@domain';
import { SessionService } from './services/session.service';

/**
 * The one gate every route goes through (spec SEG-07): public routes pass;
 * everything else needs a valid session and an `@Authorize()` action that
 * `can()` allows. A route with neither is refused, so a forgotten decorator
 * fails closed (and `PolicyCoverage` stops the application at startup).
 *
 * The check here is "may this kind of person perform this action at all?".
 * Whether a particular record is theirs is decided by the use case, which
 * answers 404 for records outside their reach.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly context: RequestContext,
  ) {}

  async canActivate(executionContext: ExecutionContext): Promise<boolean> {
    if (executionContext.getType() !== 'http') {
      return true;
    }
    const targets = [
      executionContext.getHandler(),
      executionContext.getClass(),
    ];
    if (
      this.reflector.getAllAndOverride<boolean | undefined>(
        IS_PUBLIC_KEY,
        targets,
      ) === true
    ) {
      return true;
    }

    const request = executionContext.switchToHttp().getRequest<Request>();
    const token = readSessionCookie(request);
    const session =
      token === undefined ? undefined : await this.sessions.resolve(token);
    if (session === undefined) {
      throw new DomainError('unauthenticated');
    }
    const { actor } = session;
    // Past the grace period, a Limeira master or manager without a second factor may only set it up (spec SEG-16).
    if (
      session.setupOnly &&
      this.reflector.getAllAndOverride<boolean | undefined>(
        ALLOW_SETUP_ONLY_KEY,
        targets,
      ) !== true
    ) {
      throw new DomainError('mfa_setup_required');
    }
    setRequestActor(request, actor);
    this.context.setUser(actor.id);

    const action = this.reflector.getAllAndOverride<Action | undefined>(
      POLICY_KEY,
      targets,
    );
    if (action === undefined) {
      throw new DomainError('forbidden');
    }

    // A client person naming another client's id gets the same answer as for an id that does not exist.
    const param = request.params.clientId;
    const requestedClient = typeof param === 'string' ? param : undefined;
    if (
      requestedClient !== undefined &&
      actor.side === 'client' &&
      requestedClient !== actor.clientId
    ) {
      throw new DomainError('not_found');
    }
    const target = { clientId: requestedClient ?? actor.clientId };
    if (!can(actor, action, target)) {
      throw new DomainError('forbidden');
    }
    return true;
  }
}
