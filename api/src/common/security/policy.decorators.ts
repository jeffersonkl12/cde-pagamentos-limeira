import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'cde:isPublic';

/**
 * Marks a route that needs no session. Every route must either be public or
 * declare a policy; a route with neither stops the application from starting
 * (spec SEG-07: authorization is deny-by-default and enumerable).
 */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);
