import { Transform } from 'class-transformer';
import { registerDecorator, type ValidationOptions } from 'class-validator';

import { isValidImei, normalizeImei } from './imei';

/** Normalizes to digits and validates length + Luhn check digit. */
export function IsImei(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? normalizeImei(value) || undefined : value,
    )(target, propertyName);
    registerDecorator({
      name: 'isImei',
      target: target.constructor,
      propertyName: propertyName as string,
      options: {
        message: 'El IMEI no es válido: revisá que tenga 15 dígitos.',
        ...options,
      },
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && isValidImei(value),
      },
    });
  };
}
