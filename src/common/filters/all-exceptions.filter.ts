import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  I18nContext,
  I18nValidationError,
  I18nValidationException,
} from 'nestjs-i18n';
import { QueryFailedError } from 'typeorm';
import { ApiErrorResponse } from '../interfaces/api-response.interface';
import { PgErrorCode, getPgError } from '../utils/pg-error.util';

/** Messages Nest uses when an exception is thrown without a custom message. */
const DEFAULT_HTTP_MESSAGES = new Set([
  'Not Found',
  'Bad Request',
  'Forbidden',
  'Unauthorized',
  'Conflict',
  'Internal Server Error',
  'Too Many Requests',
  'Payload Too Large',
  'ThrottlerException: Too Many Requests',
]);

const PRIORITY_CONSTRAINTS = ['isDefined', 'isNotEmpty', 'whitelistValidation'];
const constraintPriority = (name: string): number => {
  const index = PRIORITY_CONSTRAINTS.indexOf(name);
  return index === -1 ? PRIORITY_CONSTRAINTS.length : index;
};

/**
 * Single place that turns any thrown error into the API error envelope:
 * validation errors, HTTP exceptions, database errors and unknown crashes.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const i18n = I18nContext.current(host);

    const { status, message, errors, error } = this.resolve(exception, i18n);

    if (status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      this.logger.error(
        `${request.method} ${request.originalUrl} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ApiErrorResponse = {
      success: false,
      statusCode: status,
      message,
      ...(errors ? { errors } : {}),
      error,
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
    };

    response.status(status).json(body);
  }

  private resolve(
    exception: unknown,
    i18n: I18nContext | undefined,
  ): {
    status: number;
    message: string;
    errors?: Record<string, string[]>;
    error: string;
  } {
    const t = (key: string, fallback: string): string => {
      const translated = i18n?.t(key);
      return typeof translated === 'string' && translated !== key
        ? translated
        : fallback;
    };

    if (exception instanceof I18nValidationException) {
      const errors = this.flattenValidationErrors(exception.errors, i18n);
      const first = Object.values(errors)[0]?.[0];
      return {
        status: HttpStatus.BAD_REQUEST,
        message: first ?? t('error.ValidationException', 'Validation failed'),
        errors,
        error: 'ValidationException',
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const name = exception.constructor.name;
      const payload = exception.getResponse();
      const raw =
        typeof payload === 'string'
          ? payload
          : (payload as { message?: string | string[] }).message;
      const incoming = Array.isArray(raw) ? raw[0] : raw;

      const message =
        incoming && !DEFAULT_HTTP_MESSAGES.has(incoming)
          ? incoming
          : t(`error.${name}`, incoming ?? 'Error');

      return { status, message, error: name };
    }

    if (exception instanceof QueryFailedError) {
      return this.resolveDatabaseError(exception, t);
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: t('error.InternalServerErrorException', 'Internal server error'),
      error: 'InternalServerErrorException',
    };
  }

  private resolveDatabaseError(
    exception: QueryFailedError,
    t: (key: string, fallback: string) => string,
  ) {
    const pg = getPgError(exception);

    switch (pg.code) {
      case PgErrorCode.UniqueViolation:
        return {
          status: HttpStatus.CONFLICT,
          message: pg.detail?.includes('sku')
            ? t('error.DUPLICATE_SKU', 'SKU is already used by another product')
            : t('error.DUPLICATE_VALUE', 'This value already exists'),
          error: 'ConflictException',
        };
      case PgErrorCode.ForeignKeyViolation:
        return {
          status: HttpStatus.CONFLICT,
          message: t(
            'error.RESOURCE_IN_USE',
            'This item is linked to other records and cannot be changed',
          ),
          error: 'ConflictException',
        };
      case PgErrorCode.InvalidTextRepresentation:
        return {
          status: HttpStatus.BAD_REQUEST,
          message: t('error.BadRequestException', 'Invalid request'),
          error: 'BadRequestException',
        };
      default:
        return {
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          message: t('error.DATABASE_ERROR', 'Database error'),
          error: 'DatabaseError',
        };
    }
  }

  /**
   * Turns nested class-validator errors into `{ "items.0.quantity": [msg] }`,
   * translating messages created with `i18nValidationMessage('ns.KEY')`.
   */
  private flattenValidationErrors(
    errors: I18nValidationError[],
    i18n: I18nContext | undefined,
    parent = '',
    out: Record<string, string[]> = {},
  ): Record<string, string[]> {
    for (const err of errors) {
      const path = parent ? `${parent}.${err.property}` : err.property;
      // "required"-style messages are the most useful, show them first.
      const messages = Object.entries(err.constraints ?? {})
        .sort(([a], [b]) => constraintPriority(a) - constraintPriority(b))
        .map(([, m]) => this.translateConstraint(m, err, i18n));
      if (messages.length) out[path] = messages;
      if (err.children?.length) {
        this.flattenValidationErrors(err.children, i18n, path, out);
      }
    }
    return out;
  }

  private translateConstraint(
    message: string,
    err: I18nValidationError,
    i18n: I18nContext | undefined,
  ): string {
    const [key, argsJson] = message.split('|');
    // Only `namespace.KEY` strings are translation keys; plain text passes through.
    if (!i18n || !/^[\w-]+\.[\w.-]+$/.test(key)) return message;

    let args: Record<string, unknown> = {};
    try {
      args = argsJson ? (JSON.parse(argsJson) as Record<string, unknown>) : {};
    } catch {
      args = {};
    }
    const translated = i18n.t(key, {
      args: { property: err.property, value: err.value, ...args },
    });
    return typeof translated === 'string' ? translated : key;
  }
}
