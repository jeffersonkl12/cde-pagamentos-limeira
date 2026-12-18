# A person lost the authenticator and the recovery codes (spec SEG-16)

Second-factor codes come from an authenticator app; ten single-use recovery codes are shown once at enrollment. A person with neither is locked out of sign-in.

1. **Confirm who it is** by a channel other than the account's e-mail (a call to a known number, in person). This is the whole security of the procedure: a reset on someone's say-so defeats the second factor.
2. Run on the server:

   ```bash
   $C run --rm api node dist/cli/reset-mfa.js --email person@limeira.eng.br
   ```

   It prints `{"reset":true}` (or `false` when the address does not exist). It removes the factor and the recovery codes, ends every session of that person, restarts their grace period and writes an `mfa.reset` event in the audit trail.
3. The person signs in with the password (no second step) and, if they are a Limeira master or manager, enrolls again within `MFA_GRACE_DAYS`. Their account stays usable meanwhile.
4. If the **password** is lost too: they use "Esqueci minha senha" first.

A person who still has recovery codes does not need this: a recovery code works instead of the six digits, once each; they should then enroll again and keep the new codes.

If every enrolled person is locked out at once, the key probably changed: check that `MFA_KEY` is the one used before ([secret-rotation.md](secret-rotation.md)).
