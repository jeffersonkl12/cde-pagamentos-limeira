import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { MfaService } from '@identity';
import { normalizeEmail } from '@domain';
import { AppModule } from '../app.module';

/**
 * Operator command for a person who lost both the authenticator and the
 * recovery codes: removes the second factor and ends their sessions. The
 * person signs in with the password and sets a new factor up. Recorded in the
 * audit trail as `mfa.reset`.
 *
 *   docker compose run --rm api node dist/cli/reset-mfa.js --email ana@limeira.eng.br
 */
async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const index = argv.indexOf('--email');
  const email = index >= 0 ? argv[index + 1] : undefined;
  if (email === undefined) {
    process.stderr.write('Usage: reset-mfa --email <address>\n');
    process.exitCode = 2;
    return;
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const found = await app
      .get(MfaService)
      .resetByOperator(normalizeEmail(email));
    process.stdout.write(`${JSON.stringify({ reset: found })}\n`);
    process.exitCode = found ? 0 : 1;
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `reset-mfa failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
