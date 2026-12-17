import type { Request } from 'express';
import { SESSION_COOKIE } from '../http/configure-app';

/** The raw session token from the cookie, or `undefined` when absent or not a string. */
export function readSessionCookie(request: Request): string | undefined {
  const value: unknown = request.cookies?.[SESSION_COOKIE];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
