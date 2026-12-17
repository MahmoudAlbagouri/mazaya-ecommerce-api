import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ToUploadPath } from '../../../common/decorators/upload-path.decorator';
import {
  toLatinDigits,
  trimToNull,
} from '../../../common/decorators/validators.decorator';
import { TranslationDto } from '../../../common/dto/translation.dto';

const MAX_PRICE = 1_000_000;

export class ProductTranslationDto extends TranslationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60)
  size?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(100)
  brand?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(400)
  summary?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(10_000)
  description?: string | null;
}

export class CreateProductDto {
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug may only contain lowercase letters, numbers and dashes',
  })
  slug?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? toLatinDigits(value).trim() || null : value,
  )
  @IsString()
  @MaxLength(64)
  sku?: string | null;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PRICE)
  price: number;

  /** Empty / 0 removes the discount. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === '' || value === null ? null : Number(value),
  )
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_PRICE)
  discountPrice?: number | null;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ToUploadPath()
  @IsString()
  @IsNotEmpty()
  mainImage: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ToUploadPath()
  @IsString({ each: true })
  gallery?: string[];

  @IsUUID()
  categoryId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ProductTranslationDto)
  translations: ProductTranslationDto[];
}

export class UpdateProductDto extends PartialType(CreateProductDto) {}

/** The two things changed daily, editable straight from the list. */
export class QuickEditProductDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
