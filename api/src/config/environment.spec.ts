import { readMigrationEnvironment, validateEnvironment } from './environment';

const STRONG_PASSWORD = 'a'.repeat(32);

function validEnvironment(
  overrides: Record<string, string> = {},
): Record<string, unknown> {
  return {
    APP_ENV: 'development',
    PUBLIC_URL: 'http://127.0.0.1:38201',
    DATABASE_URL: `postgres://cde_app:${STRONG_PASSWORD}@db:54871/cde`,
    COOKIE_SECURE: 'false',
    COMPANY_EMAIL_DOMAIN: 'limeira.eng.br',
    ...overrides,
  };
}

describe('validateEnvironment', () => {
  it('accepts a complete environment and applies defaults', () => {
    const result = validateEnvironment(validEnvironment());

    expect(result).toMatchObject({
      APP_ENV: 'development',
      PORT: 38201,
      COOKIE_SECURE: false,
      LOG_LEVEL: 'info',
      SESSION_HOURS: 72,
      INVITATION_HOURS: 72,
      FILES_DIR: '/data/files',
      MAX_UPLOAD_MB: 500,
      CLAMAV_ENABLED: false,
    });
  });

  it('refuses to start without a required variable', () => {
    const { APP_ENV, ...withoutEnvironment } = validEnvironment();

    expect(APP_ENV).toBeDefined();
    expect(() => validateEnvironment(withoutEnvironment)).toThrow(/APP_ENV/);
  });

  it('treats empty strings as missing, so an empty TRUST_PROXY means "no proxy"', () => {
    expect(() =>
      validateEnvironment(validEnvironment({ TRUST_PROXY: '' })),
    ).not.toThrow();
    expect(() =>
      validateEnvironment(validEnvironment({ PORT: '' })),
    ).not.toThrow();
  });

  it('rejects non-numeric and out-of-range numbers', () => {
    expect(() =>
      validateEnvironment(validEnvironment({ PORT: 'abc' })),
    ).toThrow(/PORT/);
    expect(() => validateEnvironment(validEnvironment({ PORT: '80' }))).toThrow(
      /PORT/,
    );
    expect(() =>
      validateEnvironment(validEnvironment({ SESSION_HOURS: '0' })),
    ).toThrow(/SESSION_HOURS/);
  });

  it('rejects a TRUST_PROXY that trusts everything (SEG-18)', () => {
    expect(() =>
      validateEnvironment(validEnvironment({ TRUST_PROXY: '*' })),
    ).toThrow(/TRUST_PROXY/);
    expect(() =>
      validateEnvironment(validEnvironment({ TRUST_PROXY: 'true' })),
    ).toThrow(/TRUST_PROXY/);
    expect(() =>
      validateEnvironment(validEnvironment({ TRUST_PROXY: '172.18.0.0/16' })),
    ).not.toThrow();
  });

  describe('in production (INF-08)', () => {
    const production = {
      APP_ENV: 'production',
      PUBLIC_URL: 'https://cde.limeira.eng.br',
      COOKIE_SECURE: 'true',
      SMTP_HOST: 'smtp.example.test',
      MFA_KEY: Buffer.alloc(32, 7).toString('base64'),
    };

    it('accepts a safe configuration', () => {
      expect(() =>
        validateEnvironment(validEnvironment(production)),
      ).not.toThrow();
    });

    it('requires the key that encrypts the second-factor secrets', () => {
      expect(() =>
        validateEnvironment(
          validEnvironment(
            Object.fromEntries(
              Object.entries(production).filter(([key]) => key !== 'MFA_KEY'),
            ),
          ),
        ),
      ).toThrow(/MFA_KEY/);
      expect(() =>
        validateEnvironment(
          validEnvironment({ ...production, MFA_KEY: 'short' }),
        ),
      ).toThrow(/MFA_KEY/);
    });

    it('refuses an insecure cookie', () => {
      expect(() =>
        validateEnvironment(
          validEnvironment({ ...production, COOKIE_SECURE: 'false' }),
        ),
      ).toThrow(/COOKIE_SECURE/);
    });

    it('refuses a short database password', () => {
      expect(() =>
        validateEnvironment(
          validEnvironment({
            ...production,
            DATABASE_URL: 'postgres://cde_app:short@db:54871/cde',
          }),
        ),
      ).toThrow(/password/);
    });

    it('refuses to start without an SMTP server, or with simulated integrations', () => {
      const withoutSmtp = Object.fromEntries(
        Object.entries(production).filter(([key]) => key !== 'SMTP_HOST'),
      );
      expect(() => validateEnvironment(validEnvironment(withoutSmtp))).toThrow(
        /SMTP_HOST/,
      );
      expect(() =>
        validateEnvironment(
          validEnvironment({ ...production, SIGNATURE_MODE: 'simulated' }),
        ),
      ).toThrow(/SIGNATURE_MODE/);
      expect(() =>
        validateEnvironment(
          validEnvironment({ ...production, PAYMENT_MODE: 'simulated' }),
        ),
      ).toThrow(/PAYMENT_MODE/);
    });

    it('refuses a non-https public URL', () => {
      expect(() =>
        validateEnvironment(
          validEnvironment({
            ...production,
            PUBLIC_URL: 'http://cde.limeira.eng.br',
          }),
        ),
      ).toThrow(/https/);
    });
  });
});

describe('mail and webhook settings', () => {
  it('defaults to manual integrations, port 587 and no n8n', () => {
    expect(validateEnvironment(validEnvironment())).toMatchObject({
      SMTP_PORT: 587,
      SMTP_SECURE: false,
      MAIL_FROM: 'cde@limeira.eng.br',
      SIGNATURE_MODE: 'manual',
      PAYMENT_MODE: 'manual',
    });
  });

  it('wants a secret with the n8n webhook and a password with the SMTP user', () => {
    expect(() =>
      validateEnvironment(
        validEnvironment({ N8N_WEBHOOK: 'http://n8n:5678/webhook/cde' }),
      ),
    ).toThrow(/N8N_SECRET/);
    expect(() =>
      validateEnvironment(
        validEnvironment({
          N8N_WEBHOOK: 'http://n8n:5678/webhook/cde',
          N8N_SECRET: 'too-short',
        }),
      ),
    ).toThrow(/N8N_SECRET/);
    expect(() =>
      validateEnvironment(validEnvironment({ SMTP_USER: 'mailer' })),
    ).toThrow(/SMTP_PASSWORD/);
    expect(() =>
      validateEnvironment(
        validEnvironment({
          N8N_WEBHOOK: 'http://n8n:5678/webhook/cde',
          N8N_SECRET: 'a-long-enough-secret',
          SMTP_USER: 'mailer',
          SMTP_PASSWORD: 'x',
        }),
      ),
    ).not.toThrow();
  });
});

describe('readMigrationEnvironment', () => {
  it('requires the migrator connection string', () => {
    expect(() => readMigrationEnvironment({})).toThrow(
      /DATABASE_MIGRATION_URL/,
    );
    expect(
      readMigrationEnvironment({
        DATABASE_MIGRATION_URL: 'postgres://cde_migrator:secret@db:54871/cde',
      }).DATABASE_MIGRATION_URL,
    ).toContain('cde_migrator');
  });
});
