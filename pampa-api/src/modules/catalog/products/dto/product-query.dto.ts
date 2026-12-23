import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

import { PRODUCT_INSIGHTS, type ProductInsight } from '../product-insights';

export class ProductQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  /** Phone cases only: brand and model read from the product name. */
  @IsOptional()
  @IsString()
  caseBrand?: string;

  @IsOptional()
  @IsString()
  caseModel?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  isActive?: boolean;

  /** Only the products behind one of the figures of the products page. */
  @IsOptional()
  @IsIn(PRODUCT_INSIGHTS)
  insight?: ProductInsight;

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
  limit = 20;
}
