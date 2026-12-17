import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Actor } from '@domain';
import { DomainError } from '../errors/domain-error';

const actors = new WeakMap<object, Actor>();

/** Called by the authentication guard once the session is resolved. */
export function setRequestActor(request: object, actor: Actor): void {
  actors.set(request, actor);
}

export function requestActor(request: object): Actor | undefined {
  return actors.get(request);
}

/** The signed-in person, for handlers that are not `@Public()`. */
export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Actor => {
    const actor = requestActor(context.switchToHttp().getRequest<Request>());
    if (actor === undefined) {
      throw new DomainError('unauthenticated');
    }
    return actor;
  },
);
