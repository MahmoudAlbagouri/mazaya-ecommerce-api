import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { applyDecorators } from '@nestjs/common';
import { i18nValidationMessage } from 'nestjs-i18n';
import {
  toLatinDigits,
  trimToNull,
} from '../../../common/decorators/validators.decorator';

const OptionalText = (max: number) =>
  applyDecorators(
    IsOptional(),
    Transform(trimToNull),
    IsString(),
    MaxLength(max),
  );

/** Only http(s): these become links visitors click. */
const OptionalLink = (max: number) =>
  applyDecorators(
    IsOptional(),
    Transform(trimToNull),
    IsUrl(
      { protocols: ['http', 'https'], require_protocol: true },
      { message: i18nValidationMessage('error.URL_INVALID') },
    ),
    MaxLength(max),
  );

const phoneOrNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string'
    ? toLatinDigits(value).replace(/[^\d+]/g, '') || null
    : value;

const OptionalPhone = () =>
  applyDecorators(
    IsOptional(),
    Transform(phoneOrNull),
    Matches(/^\+?\d{6,15}$/, {
      message: i18nValidationMessage('error.PHONE_INVALID'),
    }),
  );

/** A branch may answer on a landline or a 9200 number, so any phone is fine here. */
export class UpdateSettingsDto {
  @OptionalText(120)
  branchNameAr?: string | null;

  @OptionalText(120)
  branchNameEn?: string | null;

  @OptionalText(300)
  addressAr?: string | null;

  @OptionalText(300)
  addressEn?: string | null;

  @OptionalText(200)
  hoursAr?: string | null;

  @OptionalText(200)
  hoursEn?: string | null;

  @OptionalLink(500)
  mapUrl?: string | null;

  @OptionalPhone()
  phone?: string | null;

  @OptionalPhone()
  whatsapp?: string | null;

  @OptionalLink(300)
  instagram?: string | null;

  @OptionalLink(300)
  tiktok?: string | null;

  @OptionalLink(300)
  snapchat?: string | null;

  @OptionalLink(300)
  x?: string | null;

  @IsOptional()
  @IsBoolean()
  acceptingOrders?: boolean;

  @OptionalText(120)
  prepTimeAr?: string | null;

  @OptionalText(120)
  prepTimeEn?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000)
  minOrder?: number;

  @OptionalText(160)
  announcementAr?: string | null;

  @OptionalText(160)
  announcementEn?: string | null;

  @OptionalText(30)
  commercialRegister?: string | null;

  @OptionalText(30)
  vatNumber?: string | null;
}
