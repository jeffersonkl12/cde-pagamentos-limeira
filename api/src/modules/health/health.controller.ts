import { Controller, Get } from '@nestjs/common';
import { Authorize, Public } from '@common';
import type { DatabaseHealth, HealthStatus } from './health-status.interface';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Liveness probe used by the container healthcheck: no session, no database. */
  @Public()
  @Get()
  check(): HealthStatus {
    return this.health.check();
  }

  /** Readiness for operators (Limeira master only): includes the database round trip. */
  @Authorize('health.deep')
  @Get('deep')
  deep(): Promise<DatabaseHealth> {
    return this.health.checkDatabase();
  }
}
