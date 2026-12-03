import { registerDecorator, ValidationOptions } from 'class-validator';
import { parseIsoWithOffset } from '../../../shared/utils/time';

export function IsIsoWithOffset(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isIsoWithOffset',
      target: target.constructor,
      propertyName,
      options: {
        message: `${propertyName} must be an ISO 8601 timestamp with offset (Z or +-HH:mm)`,
        ...options,
      },
      validator: {
        validate: (v: unknown) =>
          typeof v === 'string' && parseIsoWithOffset(v) !== null,
      },
    });
}
