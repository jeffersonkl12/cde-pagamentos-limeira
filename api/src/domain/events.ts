/**
 * Audit events that stay in the audit trail and are not sent to n8n: access,
 * downloads and the like (spec 9.2 "só auditoria"). Every other event is
 * relayed, so n8n can decide who to tell by the person's notification preferences.
 */
const AUDIT_ONLY = new Set([
  'login',
  'login.failed',
  'password.requested',
  'invitation.sent',
  'file.downloaded',
  'file.download_confirmed',
  'project.set_downloaded',
  'project.folder',
  'admin',
]);

const AUDIT_ONLY_PREFIXES = ['job.'];

export function isRelayedEvent(type: string): boolean {
  return (
    !AUDIT_ONLY.has(type) &&
    !AUDIT_ONLY_PREFIXES.some((prefix) => type.startsWith(prefix))
  );
}
