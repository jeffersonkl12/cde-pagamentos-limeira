import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { BootstrapService } from '@identity';
import { AppModule } from '../app.module';

interface Arguments {
  name: string;
  email: string;
}

function readArguments(argv: readonly string[]): Arguments | undefined {
  const value = (flag: string): string | undefined => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  const name = value('--name');
  const email = value('--email');
  return name !== undefined && email !== undefined
    ? { name, email }
    : undefined;
}

/**
 * Operator command: creates the first Limeira master and prints the single-use
 * invitation token. There is no public sign-up (spec RN-CAD-01), so this is how
 * the chain of invitations starts.
 *
 *   docker compose run --rm api node dist/cli/create-master.js --name "Ana Souza" --email ana@limeira.eng.br
 */
async function main(): Promise<void> {
  const args = readArguments(process.argv.slice(2));
  if (args === undefined) {
    process.stderr.write(
      'Usage: create-master --name "<full name>" --email <address>\n',
    );
    process.exitCode = 2;
    return;
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const created = await app
      .get(BootstrapService)
      .createMaster(args.name, args.email);
    process.stdout.write(
      `${JSON.stringify({ userId: created.userId, invitationToken: created.invitationToken })}\n`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `create-master failed: ${error instanceof Error ? error.message : 'unknown error'}\n`,
  );
  process.exitCode = 1;
});
