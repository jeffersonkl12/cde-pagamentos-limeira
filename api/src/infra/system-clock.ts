import { Injectable } from '@nestjs/common';
import { Clock } from '@domain';

/** The only place that reads the system clock (spec 11.3). */
@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
