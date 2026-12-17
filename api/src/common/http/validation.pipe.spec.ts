import { IsEmail, IsString, MinLength } from 'class-validator';
import { DomainError } from '../errors/domain-error';
import { createValidationPipe } from './validation.pipe';

class SampleDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(3)
  name!: string;
}

async function transform(body: object): Promise<unknown> {
  return createValidationPipe().transform(body, {
    type: 'body',
    metatype: SampleDto,
  });
}

describe('validation pipe', () => {
  it('passes a valid body', async () => {
    await expect(
      transform({ email: 'a@b.co', name: 'Ana' }),
    ).resolves.toMatchObject({
      email: 'a@b.co',
    });
  });

  it('rejects unknown fields instead of dropping them (spec 2.1 item 3)', async () => {
    const error = await transform({
      email: 'a@b.co',
      name: 'Ana',
      role: 'master',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(DomainError);
    expect(error).toMatchObject({
      code: 'validation_failed',
      status: 422,
      details: { fields: [{ field: 'role', rules: ['whitelistValidation'] }] },
    });
  });

  it('reports field names and rule ids, never the submitted values', async () => {
    const error = await transform({
      email: 'secret-not-an-email',
      name: 'A',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(DomainError);
    expect(JSON.stringify(error)).not.toContain('secret-not-an-email');
    expect(error).toMatchObject({
      details: {
        fields: [
          { field: 'email', rules: ['isEmail'] },
          { field: 'name', rules: ['minLength'] },
        ],
      },
    });
  });
});
