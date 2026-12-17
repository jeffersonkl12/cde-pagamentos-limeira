import { SetMetadata } from '@nestjs/common';
import type { Action } from '@domain';

export const POLICY_KEY = 'cde:policy';

/**
 * Declares the action a route performs. The authentication guard resolves the
 * session and asks `can()` whether the person may perform it; object-level
 * checks (is this project visible to them?) happen inside the use case.
 */
export const Authorize = (action: Action): MethodDecorator & ClassDecorator =>
  SetMetadata(POLICY_KEY, action);
