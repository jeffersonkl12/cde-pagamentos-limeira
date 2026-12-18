# Change the SMTP provider or password

**When:** moving to another provider, the credential was rotated, or e-mails stop leaving (the outbox grows: see [reprocess-outbox.md](reprocess-outbox.md)).

1. Get host, port, whether TLS starts at connect (`SMTP_SECURE=true`, port 465) or by STARTTLS (`false`, port 587), user and password.
2. Edit `.env` by hand: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM` (the sender must be allowed by the provider, and its domain should have SPF, DKIM and DMARC set up, or the messages go to spam).
3. Apply: `$C up -d --force-recreate worker api`. The worker sends the e-mails, the api only queues them. Production refuses to start without `SMTP_HOST`, and `SMTP_USER` needs `SMTP_PASSWORD`.
4. Test: ask a Limeira master to use "Esqueci minha senha" with an address you can read, or resend an invitation ([resend-invitations.md](resend-invitations.md)). The message is delivered within a minute.
5. Messages that failed while the old settings were wrong are retried by themselves (20 attempts with growing delay). Dead ones need [reprocess-outbox.md](reprocess-outbox.md).

Never put the password in the compose files or in chat: only in `.env`.
