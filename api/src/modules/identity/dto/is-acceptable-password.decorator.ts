import { registerDecorator } from 'class-validator';
import { isAcceptablePassword } from '@domain';

/** At least 10 characters, with letters and digits (spec RF-ACE-03). The value is never echoed in the error. */
export function IsAcceptablePassword(): PropertyDecorator {
  return (target, propertyKey) => {
    if (typeof propertyKey !== 'string') {
      return;
    }
    registerDecorator({
      name: 'isAcceptablePassword',
      target: target.constructor,
      propertyName: propertyKey,
      validator: {
        validate: (value: unknown): boolean =>
          typeof value === 'string' && isAcceptablePassword(value),
      },
    });
  };
}
