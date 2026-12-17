import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';

export const PASSWORD_MIN_LENGTH = 8;

/** Arabic / Persian keyboards type `٠٥٠` or `۰۵۰`; phones are stored as `050`. */
export const toLatinDigits = (value: string): string =>
  value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));

/** Digits and a leading plus; spaces, dashes and invisible marks are dropped. */
const compactPhone = (value: string): string =>
  toLatinDigits(value).replace(/[^\d+]/g, '');

/** A Saudi mobile in any of its spellings: `05…`, `5…`, `9665…`, `+9665…`, `009665…`. */
const SAUDI_MOBILE = /^(?:\+966|00966|966)?0?(5\d{8})$/;

/**
 * The one spelling a number is stored and compared in (`+9665XXXXXXXX`), or
 * `null` when the branch could not call it.
 */
export function normalizeSaudiMobile(phone: string): string | null {
  const match = SAUDI_MOBILE.exec(compactPhone(phone));
  return match ? `+966${match[1]}` : null;
}

/** Accepts any spelling and hands the controller the normalized number. */
export const IsSaudiMobile = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string'
        ? (normalizeSaudiMobile(value) ?? value)
        : value,
    ),
    IsString({ message: i18nValidationMessage('order.PHONE_INVALID') }),
    Matches(/^\+9665\d{8}$/, {
      message: i18nValidationMessage('order.PHONE_INVALID'),
    }),
  );

export const IsNormalizedEmail = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toLowerCase() : value,
    ),
    IsEmail({}, { message: i18nValidationMessage('user.EMAIL_INVALID') }),
    MaxLength(150),
  );

export const IsStrongPassword = () =>
  applyDecorators(
    IsString({ message: i18nValidationMessage('user.PASSWORD_REQUIRED') }),
    MinLength(PASSWORD_MIN_LENGTH, {
      message: i18nValidationMessage('user.PASSWORD_SHORT'),
    }),
    MaxLength(128),
  );

/** Trims text; blank becomes `null` so optional columns are cleared, not blank. */
export const trimToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || null : value;
