#!/bin/sh
# Creates .env from .env.example with freshly generated database passwords.
# Never overwrites an existing .env and never prints the passwords.
set -eu
cd "$(dirname "$0")/.."

if [ -e .env ]; then
  echo ".env already exists; nothing to do."
  exit 0
fi

gen() { head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# 32 random bytes in base64: the key that encrypts the second-factor secrets (MFA_KEY).
genkey() { head -c 32 /dev/urandom | base64 | tr -d '\n'; }

# Hex passwords are safe inside connection URLs (no characters that need encoding).
sed \
  -e "s|^DB_ADMIN_PASSWORD=.*|DB_ADMIN_PASSWORD=$(gen)|" \
  -e "s|^DB_MIGRATOR_PASSWORD=.*|DB_MIGRATOR_PASSWORD=$(gen)|" \
  -e "s|^DB_APP_PASSWORD=.*|DB_APP_PASSWORD=$(gen)|" \
  -e "s|^MFA_KEY=.*|MFA_KEY=$(genkey)|" \
  .env.example > .env
chmod 600 .env
echo ".env created with generated database passwords and MFA key (mode 600)."
