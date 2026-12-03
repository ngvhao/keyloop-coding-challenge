import { HttpStatus } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { AppException } from '../../common/errors';
import type { PgDriverError } from '../types/error.types';

/**
 * Builds the standard 404 error for a missing record.
 * @param what Record type, e.g. `'Vehicle'`.
 * @param id Id that was looked up.
 * @returns `AppException` with code `NOT_FOUND` (404).
 */
export const notFound = (what: string, id: string): AppException =>
  new AppException(
    'NOT_FOUND',
    HttpStatus.NOT_FOUND,
    `${what} ${id} not found`,
  );

/**
 * Extracts the PostgreSQL driver error from a TypeORM error.
 * @param e Any thrown value.
 * @returns The driver error (`code`, `constraint`), or `null` if `e` is not a `QueryFailedError`.
 */
export function pgError(e: unknown): PgDriverError | null {
  return e instanceof QueryFailedError
    ? (e.driverError as PgDriverError)
    : null;
}
