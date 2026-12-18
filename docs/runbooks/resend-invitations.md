# Resend invitations

An invitation link is single-use and valid for `INVITATION_HOURS` (default 72). A person whose link expired, was lost or was never delivered gets a new one; the old link stops working.

## Through the system (normal)

Whoever holds the permission `user.invite` over that account uses **Reenviar convite** (`POST /api/v1/users/{id}/invitation`; the rules of who may invite whom are RN-CAD in the spec). An inactive person cannot be invited. Nothing else is needed.

## When nobody with access can sign in

For the first Limeira master only, an operator creates a new account (there is no other way in):

```bash
$C run --rm api node dist/cli/create-master.js --name "Full Name" --email person@limeira.eng.br
```

It prints the single-use token; the e-mail with the link is queued as well. Hand the token over through a safe channel and never log it. If the address already exists, the command refuses: use the system, or an existing master resends the invitation.

## Check

The person receives the e-mail within a minute. If not, look at the outbox ([reprocess-outbox.md](reprocess-outbox.md)): dead `invitation.email` messages (invitations and password resets) lost their token on purpose (spec SEG-17), so **resend the invitation** (or ask the person to use "Esqueci minha senha" again) instead of re-queueing the dead message.
