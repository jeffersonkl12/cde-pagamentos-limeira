import { Injectable } from '@nestjs/common';
import { utimesSync, writeFileSync } from 'node:fs';

export const CONVERTER_HEARTBEAT_FILE = '/tmp/converter-heartbeat';

/**
 * The container health check reads the age of this file. The loop touches it
 * between models; a conversion can block the event loop for minutes, so the
 * health check allows a long silence.
 */
@Injectable()
export class ConverterHeartbeat {
  private created = false;

  touch(): void {
    if (!this.created) {
      writeFileSync(CONVERTER_HEARTBEAT_FILE, '');
      this.created = true;
      return;
    }
    const now = new Date();
    utimesSync(CONVERTER_HEARTBEAT_FILE, now, now);
  }
}
