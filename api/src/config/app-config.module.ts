import { DynamicModule, Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppConfig } from './app-config.service';
import { validateEnvironment } from './environment';

@Global()
@Module({})
export class AppConfigModule {
  /** Validates the environment when the application module is built, so a bad setup stops the start (spec INF-08). */
  static forRoot(): DynamicModule {
    return {
      module: AppConfigModule,
      imports: [
        ConfigModule.forRoot({
          // Configuration comes from the process environment only; no .env file is read (docs/RULER.md, section 8).
          ignoreEnvFile: true,
          validate: validateEnvironment,
          cache: true,
        }),
      ],
      providers: [AppConfig],
      exports: [AppConfig],
    };
  }
}
