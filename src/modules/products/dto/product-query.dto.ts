import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export enum ProductSortOrder {
  /** Best match first; only meaningful with a search term. */
  RELEVANCE = 'relevance',
  NEWEST = 'newest',
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
  /** Biggest saving first. */
  DISCOUNT = 'discount',
}

const blankToUndefined = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

/** Shared filters for product listings (shop, category pages, admin). */
export class ProductQueryDto extends PaginationDto {
  @IsOptional()
  @Transform(blankToUndefined)
  @IsString()
  @MaxLength(100)
  searchTerm?: string;

  @IsOptional()
  @Transform(blankToUndefined)
  @IsUUID()
  categoryId?: string;

  /** Only products with a discount. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value === 'true' : value,
  )
  @IsBoolean()
  offers?: boolean;

  /** Defaults to relevance while searching, newest otherwise. */
  @IsOptional()
  @Transform(blankToUndefined)
  @IsEnum(ProductSortOrder)
  sortBy?: ProductSortOrder;
}

export enum StockFilter {
  LOW = 'low',
  OUT = 'out',
}

export class AdminProductQueryDto extends ProductQueryDto {
  @IsOptional()
  @Transform(blankToUndefined)
  @IsEnum(StockFilter)
  stock?: StockFilter;
}

export class ProductSearchQueryDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  q: string;
}
