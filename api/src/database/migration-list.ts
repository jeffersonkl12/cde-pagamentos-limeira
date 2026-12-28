import type { MigrationInterface } from 'typeorm';
import { Foundation1797000000001 } from './migrations/1797000000001-foundation.migration';
import { Identity1797000000002 } from './migrations/1797000000002-identity.migration';
import { Outbox1797000000003 } from './migrations/1797000000003-outbox.migration';
import { Commercial1797000000004 } from './migrations/1797000000004-commercial.migration';
import { Projects1797000000005 } from './migrations/1797000000005-projects.migration';
import { Files1797000000006 } from './migrations/1797000000006-files.migration';
import { Notifications1797000000007 } from './migrations/1797000000007-notifications.migration';
import { Mfa1797000000009 } from './migrations/1797000000009-mfa.migration';
import { Ifc1797000000008 } from './migrations/1797000000008-ifc.migration';
import { RequestAttachments1797000000010 } from './migrations/1797000000010-request-attachments.migration';
import { ResponsibleDesigners1797000000011 } from './migrations/1797000000011-responsible-designers.migration';

/**
 * Every migration, in order. Listed explicitly (no file globs) so the same
 * list works from TypeScript sources and from the compiled output.
 * A migration that has been applied anywhere must never be edited: add a new one.
 */
export const MIGRATIONS: (new () => MigrationInterface)[] = [
  Foundation1797000000001,
  Identity1797000000002,
  Outbox1797000000003,
  Commercial1797000000004,
  Projects1797000000005,
  Files1797000000006,
  Notifications1797000000007,
  Ifc1797000000008,
  Mfa1797000000009,
  RequestAttachments1797000000010,
  ResponsibleDesigners1797000000011,
];
