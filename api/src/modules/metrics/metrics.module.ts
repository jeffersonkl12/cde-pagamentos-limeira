import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { HealthModule } from '@health';
import { MetricsServer } from './metrics.server';
import { MetricsService } from './metrics.service';

@Module({
  imports: [HealthModule],
  providers: [MetricsService, MetricsServer],
  exports: [MetricsService, MetricsServer],
})
export class MetricsModule implements NestModule {
  constructor(private readonly metrics: MetricsService) {}

  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(this.metrics.middleware())
      .forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
