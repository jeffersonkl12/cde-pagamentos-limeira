import type { INestApplication } from '@nestjs/common';
import { Server } from 'node:http';

function isServer(value: unknown): value is Server {
  return value instanceof Server;
}

/** `getHttpServer()` is typed `any`; this narrows it once so tests stay fully typed. */
export function httpServer(app: INestApplication): Server {
  const server: unknown = app.getHttpServer();
  if (!isServer(server)) {
    throw new Error('The application does not expose a Node HTTP server');
  }
  return server;
}
