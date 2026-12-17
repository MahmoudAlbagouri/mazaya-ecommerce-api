import { QueryFailedError } from 'typeorm';

/** PostgreSQL error codes the API reacts to. */
export enum PgErrorCode {
  UniqueViolation = '23505',
  ForeignKeyViolation = '23503',
  InvalidTextRepresentation = '22P02',
}

export interface PgErrorInfo {
  code?: string;
  detail?: string;
  constraint?: string;
}

export function getPgError(error: QueryFailedError): PgErrorInfo {
  const driverError = (
    error as QueryFailedError & { driverError?: PgErrorInfo }
  ).driverError;
  return {
    code: driverError?.code,
    detail: driverError?.detail,
    constraint: driverError?.constraint,
  };
}

export function isPgError(error: unknown, code: PgErrorCode): boolean {
  return error instanceof QueryFailedError && getPgError(error).code === code;
}
