import { ConsoleLogger, LogLevel as NestLogLevel } from '@nestjs/common';
import { LogLevel } from '@config';

const LEVELS: Record<LogLevel, NestLogLevel[]> = {
  [LogLevel.Error]: ['fatal', 'error'],
  [LogLevel.Warn]: ['fatal', 'error', 'warn'],
  [LogLevel.Info]: ['fatal', 'error', 'warn', 'log'],
  [LogLevel.Debug]: ['fatal', 'error', 'warn', 'log', 'debug'],
};

/** Structured JSON logs on stdout (spec 2.1 item 13, OP-01). */
export function createJsonLogger(level: LogLevel): ConsoleLogger {
  return new ConsoleLogger({ json: true, logLevels: LEVELS[level] });
}
