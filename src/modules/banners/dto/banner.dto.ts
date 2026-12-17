import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import { ToUploadPath } from '../../../common/decorators/upload-path.decorator';
import { trimToNull } from '../../../common/decorators/validators.decorator';

export class CreateBannerDto {
  @ToUploadPath()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  image: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value || null)
  @ToUploadPath()
  @IsString()
  @MaxLength(500)
  mobileImage?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleAr: string;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(150)
  titleEn?: string | null;

  /** A path inside the store or an http(s) address; never `javascript:`. */
  @IsOptional()
  @Transform(trimToNull)
  @Matches(/^(\/(?!\/)|https?:\/\/)\S*$/, {
    message: i18nValidationMessage('error.URL_INVALID'),
  })
  @MaxLength(500)
  link?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  order?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateBannerDto extends PartialType(CreateBannerDto) {}
