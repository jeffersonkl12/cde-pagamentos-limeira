import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextStore {
  readonly requestId: string;
  readonly ip: string;
  /** Filled by the authentication guard once the session is resolved. */
  userId?: string;
}

/**
 * Per-request data (request id, client IP, user) available anywhere without
 * threading it through every call. Backed by `AsyncLocalStorage`, so it holds
 * no cross-request state.
 */
@Injectable()
export class RequestContext {
  private readonly storage = new AsyncLocalStorage<RequestContextStore>();

  run<T>(store: RequestContextStore, work: () => T): T {
    return this.storage.run(store, work);
  }

  get requestId(): string | undefined {
    return this.storage.getStore()?.requestId;
  }

  get ip(): string | undefined {
    return this.storage.getStore()?.ip;
  }

  get userId(): string | undefined {
    return this.storage.getStore()?.userId;
  }

  setUser(userId: string): void {
    const store = this.storage.getStore();
    if (store) {
      store.userId = userId;
    }
  }
}
