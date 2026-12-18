import { Injectable, Logger } from '@nestjs/common';
import { createServer } from 'node:http';
import type { Server, ServerResponse } from 'node:http';
import { MetricsService } from './metrics.service';

const BIND_ADDRESS = '0.0.0.0';
const METRICS_PATH = '/metrics';

/**
 * Serves `/metrics` on a port of its own (spec OP-03). The port is never
 * published by Compose and has no proxy label, so only containers on the
 * internal network can scrape it; the public API port has no `/metrics`.
 */
@Injectable()
export class MetricsServer {
  private readonly logger = new Logger(MetricsServer.name);
  private server: Server | null = null;

  constructor(private readonly metrics: MetricsService) {}

  /** Starts listening and answers the port in use (useful when 0 asked for any free port). */
  start(port: number): Promise<number> {
    return new Promise((resolve, reject) => {
      const server = createServer((request, response) => {
        void this.answer(request.method, request.url, response);
      });
      server.once('error', reject);
      server.listen(port, BIND_ADDRESS, () => {
        const address = server.address();
        this.server = server;
        this.logger.log(`Metrics on port ${port}`);
        resolve(
          typeof address === 'object' && address !== null ? address.port : port,
        );
      });
    });
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    if (server === null) {
      return;
    }
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }

  private async answer(
    method: string | undefined,
    url: string | undefined,
    response: ServerResponse,
  ): Promise<void> {
    if (method !== 'GET' || url?.split('?')[0] !== METRICS_PATH) {
      response.writeHead(404).end();
      return;
    }
    try {
      const body = await this.metrics.render();
      response.writeHead(200, {
        'Content-Type': this.metrics.contentType,
        'Cache-Control': 'no-store',
      });
      response.end(body);
    } catch {
      response.writeHead(500).end();
    }
  }
}
