import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Readable } from 'node:stream';
import { AppConfig } from '@config';
import { FileStorage } from '@files';
import { ConverterHeartbeat } from './converter-heartbeat.service';
import { ConversionQueue } from './conversion-queue.service';
import { IfcConverter } from './ifc-converter.service';

const IDLE_WAIT_MS = 5000;
/** A `.frag` is smaller than the IFC; this is only a ceiling against a runaway result. */
const FRAG_CEILING_FACTOR = 4;

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * The converter's loop: takes one model at a time, converts it and stores the
 * result. It lives in its own process (the `converter` service), so a model
 * that exhausts memory stops that process only (spec phase 7).
 */
@Injectable()
export class ConversionRunner
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(ConversionRunner.name);
  private stopped = false;
  private loop: Promise<void> | null = null;

  constructor(
    private readonly queue: ConversionQueue,
    private readonly converter: IfcConverter,
    private readonly storage: FileStorage,
    private readonly config: AppConfig,
    private readonly heartbeat: ConverterHeartbeat,
  ) {}

  onApplicationBootstrap(): void {
    this.loop = this.run();
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    await this.loop;
  }

  private async run(): Promise<void> {
    while (!this.stopped) {
      this.heartbeat.touch();
      let worked = false;
      try {
        worked = await this.runOnce();
      } catch (error) {
        this.logger.error(
          `conversion loop failed: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
      if (!worked) {
        await sleep(IDLE_WAIT_MS);
      }
    }
  }

  /** Converts the next model in the queue; `false` when there is none. */
  async runOnce(): Promise<boolean> {
    const claimed = await this.queue.claim();
    if (claimed === null) {
      return false;
    }
    const copy = await this.storage.materialize(claimed.storageKey);
    try {
      const bytes = await this.converter.convert(copy.path);
      const stored = await this.storage.write(
        Readable.from([
          Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength),
        ]),
        {
          maxBytes: Math.max(
            this.config.maxUploadBytes * FRAG_CEILING_FACTOR,
            bytes.byteLength,
          ),
          checkHead: () => undefined,
        },
      );
      await this.queue.complete(claimed.fileId, stored);
      this.logger.log(`converted ${claimed.name} (${stored.size} bytes)`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown error';
      const gaveUp = await this.queue.fail(claimed, reason);
      this.logger.warn(
        `conversion of ${claimed.name} failed (attempt ${claimed.attempts})${gaveUp ? ', giving up' : ''}: ${reason}`,
      );
    } finally {
      await copy.release();
    }
    return true;
  }
}
