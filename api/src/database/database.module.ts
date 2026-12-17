import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfig } from '@config';
import { TransactionService } from './transaction.service';

const POOL_SIZE = 10;
const CONNECTION_TIMEOUT_MS = 5_000;

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        type: 'postgres',
        url: config.databaseUrl,
        applicationName: 'cde-api',
        // The schema changes only through versioned migrations run by the
        // migrator role (spec 0.4 rule 5); the application never alters it.
        synchronize: false,
        migrationsRun: false,
        autoLoadEntities: true,
        // The app role cannot create extensions; the schema already has them.
        installExtensions: false,
        poolSize: POOL_SIZE,
        connectTimeoutMS: CONNECTION_TIMEOUT_MS,
      }),
    }),
  ],
  providers: [TransactionService],
  exports: [TransactionService],
})
export class DatabaseModule {}
