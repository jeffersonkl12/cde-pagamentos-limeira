import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './policy.decorators';
import { POLICY_KEY } from './authorize.decorator';

/**
 * Fail-fast check for deny-by-default (spec SEG-07): at startup, every route
 * handler must be `@Public()` or carry an `@Authorize(...)` policy.
 */
@Injectable()
export class PolicyCoverage implements OnApplicationBootstrap {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly reflector: Reflector,
  ) {}

  onApplicationBootstrap(): void {
    const missing = this.routesWithoutPolicy();
    if (missing.length > 0) {
      throw new Error(
        `Routes without @Public() or @Authorize(): ${missing.join(', ')}`,
      );
    }
  }

  routesWithoutPolicy(): string[] {
    const missing: string[] = [];
    for (const wrapper of this.discovery.getControllers()) {
      const instance: unknown = wrapper.instance;
      if (typeof instance !== 'object' || instance === null) {
        continue;
      }
      const prototype: unknown = Object.getPrototypeOf(instance);
      if (typeof prototype !== 'object' || prototype === null) {
        continue;
      }
      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler: unknown = Reflect.get(prototype, name);
        if (typeof handler !== 'function') {
          continue;
        }
        const isRoute =
          Reflect.getMetadata(PATH_METADATA, handler) !== undefined;
        if (!isRoute) {
          continue;
        }
        const targets = [handler, instance.constructor];
        const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
          IS_PUBLIC_KEY,
          targets,
        );
        const policy = this.reflector.getAllAndOverride<string | undefined>(
          POLICY_KEY,
          targets,
        );
        if (isPublic !== true && policy === undefined) {
          missing.push(`${instance.constructor.name}.${name}`);
        }
      }
    }
    return missing;
  }
}
