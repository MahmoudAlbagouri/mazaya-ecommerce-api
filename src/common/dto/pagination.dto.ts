import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { PaginationMeta } from '../interfaces/api-response.interface';

export class PaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 12;
}

export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number,
  itemCount: number,
): PaginationMeta {
  return {
    totalItems: total,
    itemCount,
    itemsPerPage: limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    currentPage: page,
  };
}
