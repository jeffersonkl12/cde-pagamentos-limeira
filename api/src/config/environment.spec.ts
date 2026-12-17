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
    };

    it('accepts a safe configuration', () => {
      expect(() =>
        validateEnvironment(validEnvironment(production)),
      ).not.toThrow();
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
