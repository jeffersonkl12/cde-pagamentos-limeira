import { Transform } from 'class-transformer';
import type { TransformFnParams } from 'class-transformer';
import { registerDecorator } from 'class-validator';
import { isValidCnpj, normalizeCnpj } from '@domain';

function normalize(params: TransformFnParams): unknown {
  const raw: unknown = params.value;
  return typeof raw === 'string' ? normalizeCnpj(raw) : raw;
}

/** A CNPJ, classic numeric or alphanumeric, with a valid check digit (spec RN-CAD-02). Stored without mask. */
export function IsCnpj(): PropertyDecorator {
  return (target, propertyKey) => {
    if (typeof propertyKey !== 'string') {
      return;
    }
    Transform(normalize)(target, propertyKey);
    registerDecorator({
      name: 'isCnpj',
      target: target.constructor,
      propertyName: propertyKey,
      validator: {
        validate: (value: unknown): boolean =>
          typeof value === 'string' && isValidCnpj(value),
      },
    });
  };
}
